const { Op } = require('sequelize');
const db = require('../db');

const Cours = db.Cours;
const Appel = db.Appel;
const Adherent = db.Adherent;
const Dojo = db.Dojo;
const Utilisateur = db.Utilisateur;

// ─────────────────────────────────────────────
// Utilitaire : calcul semaine ISO
// ─────────────────────────────────────────────
function getISOWeek(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;

  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));

  return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

// ─────────────────────────────────────────────
// Fonction principale : stats détaillées par prof
// ─────────────────────────────────────────────
async function getStatsByProf(profId) {

  // 1) Récupérer les cours du prof
  const profAvecCours = await Utilisateur.findByPk(profId, {
    include: [
      {
        model: Cours,
        include: [{ model: Dojo, attributes:['id','nom'] }]
      }
    ]
  });

  if (!profAvecCours || profAvecCours.Cours.length === 0) {
    return {
      profId,
      message: "Aucun cours pour ce prof",
      statsParDojo: []
    };
  }

  const coursIds = profAvecCours.Cours.map(c => c.id);

  // 2) Récupérer les appels
  const appels = await Appel.findAll({
    where: {
      coursId: { [Op.in]: coursIds }
    },
    include: [
      { model: Adherent, attributes:['id','nom','prenom'] },

      { 
        model: Cours,
        as: 'Cour',                   
        include: [{ model: Dojo, attributes:['id','nom'] }]
      }
    ]
  });

  const semaineActuelle = getISOWeek(new Date());

  // Sécurité début d’année
  let semainePrecedente = semaineActuelle - 1;
  if (semainePrecedente <= 0) {
    semainePrecedente = 52;
  }

  let statsDojo = {};
  let global = { totalAppels: 0, presences: 0 };

  appels.forEach(a => {

    const dojoId = a.Cours?.Dojo?.id || 0;
    const dojoNom = a.Cours?.Dojo?.nom || "Sans dojo";

    const coursId = a.coursId;
    const coursNom = a.Cours?.nom || "Cours";

    // Init dojo
    if (!statsDojo[dojoId]) {
      statsDojo[dojoId] = {
        dojoId,
        dojoNom,
        totalAppels: 0,
        presences: 0,
        cours: {}
      };
    }

    // Init cours
    if (!statsDojo[dojoId].cours[coursId]) {
      statsDojo[dojoId].cours[coursId] = {
        coursId,
        coursNom,
        totalAppels: 0,
        presences: 0,

        semaineActuelle: { total: 0, presences: 0 },
        semainePrecedente: { total: 0, presences: 0 }
      };
    }

    const present = a.status === true || a.status === 1;

    // Global prof
    global.totalAppels++;
    if (present) global.presences++;

    // Global dojo
    statsDojo[dojoId].totalAppels++;
    if (present) statsDojo[dojoId].presences++;

    // Par cours
    const sc = statsDojo[dojoId].cours[coursId];

    sc.totalAppels++;

    if (a.semaine === semaineActuelle) {

      sc.semaineActuelle.total++;
      if (present) sc.semaineActuelle.presences++;

    } else if (a.semaine === semainePrecedente) {

      sc.semainePrecedente.total++;
      if (present) sc.semainePrecedente.presences++;
    }
  });

  // Format final
  const pct = (p,t) => t === 0 ? 0 : Math.round(p/t*100);

  const statsParDojo = Object.values(statsDojo).map(d => ({

    dojoId: d.dojoId,
    dojoNom: d.dojoNom,

    totalAppels: d.totalAppels,
    presences: d.presences,
    pourcentageDojo: pct(d.presences, d.totalAppels),

    cours: Object.values(d.cours).map(c => ({

      coursId: c.coursId,
      cours: c.coursNom,

      totalAppels: c.totalAppels,
      presences: c.presences,
      pourcentageGlobal: pct(c.presences, c.totalAppels),

      semaineActuelle: {
        ...c.semaineActuelle,
        pourcentage: pct(
          c.semaineActuelle.presences,
          c.semaineActuelle.total
        )
      },

      semainePrecedente: {
        ...c.semainePrecedente,
        pourcentage: pct(
          c.semainePrecedente.presences,
          c.semainePrecedente.total
        )
      }
    }))
  }));

  return {
    profId,
    semaineActuelle,

    global: {
      ...global,
      pourcentage: pct(global.presences, global.totalAppels)
    },

    statsParDojo
  };
}

// ─────────────────────────────────────────────
// Agrégation globale (actuelle + précédente)
// ─────────────────────────────────────────────
function computeGlobalFromResult(statsParDojo) {

  let actuelle = { total: 0, presences: 0 };
  let precedente = { total: 0, presences: 0 };

  statsParDojo.forEach(dojo => {
    dojo.cours.forEach(c => {

      actuelle.total += c.semaineActuelle.total;
      actuelle.presences += c.semaineActuelle.presences;

      precedente.total += c.semainePrecedente.total;
      precedente.presences += c.semainePrecedente.presences;
    });
  });

  const pct = (p,t) => t === 0 ? 0 : Math.round(p/t*100);

  const pctActuelle = pct(actuelle.presences, actuelle.total);
  const pctPrecedente = pct(precedente.presences, precedente.total);

  return {
    semaineActuelle: {
      total: actuelle.total,
      presences: actuelle.presences,
      pourcentage: pctActuelle
    },

    semainePrecedente: {
      total: precedente.total,
      presences: precedente.presences,
      pourcentage: pctPrecedente
    },

    evolution: pctActuelle - pctPrecedente
  };
}

// ─────────────────────────────────────────────
// Fonction publique : GLOBAL UNIQUEMENT
// ─────────────────────────────────────────────
async function getGlobalRatesByProf(profId) {

  const stats = await getStatsByProf(profId);

  if (!stats.statsParDojo || stats.statsParDojo.length === 0) {
    return {
      profId,
      message: "Aucun cours",
      tauxGlobal: null
    };
  }

  const tauxGlobal =
    computeGlobalFromResult(stats.statsParDojo);

  return {
    profId,
    semaineActuelle: stats.semaineActuelle,

    // SEULEMENT LE GLOBAL
    tauxGlobal
  };
}

module.exports = {
  getStatsByProf,
  getGlobalRatesByProf
};
