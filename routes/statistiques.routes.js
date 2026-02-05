const express = require('express');
const db = require('../db');
const router = express.Router();
const Dojo = db.Dojo;
const Utilisateur = db.Utilisateur;
const Cours = db.Cours;
const Adherent = db.Adherent;
const Appel = db.Appel;
const { Op } = require('sequelize');
const moment = require('moment');
const profStatsService = require('../services/stats');

const { Sequelize,  } = require('sequelize');
const {
  getStatsByProf,
  getGlobalRatesByProf
} = require('../services/stats');





router.get('/presence_semaine_travail', async (req, res) => {
  try {
    const distinctDates = await Appel.findAll({
      attributes: [[Sequelize.fn('DISTINCT', Sequelize.col('date')), 'date']],
      order: [['date', 'ASC']]
    });

    const dateList = distinctDates.map(d => new Date(d.getDataValue('date')));

    if (dateList.length === 0) {
      return res.status(200).json([]);
    }

    let semaineTravail = 1;
    let currentWeekISO = getISOWeek(dateList[0]);
    let debutSemaine = dateList[0].toISOString().split('T')[0];

    for (let i = 1; i < dateList.length; i++) {
      const currentDate = dateList[i];
      const weekISO = getISOWeek(currentDate);

      if (weekISO !== currentWeekISO) {
        semaineTravail++;
        currentWeekISO = weekISO;
        debutSemaine = currentDate.toISOString().split('T')[0];
      }
    }

    // Maintenant on a : semaineTravail et debutSemaine (de la semaine actuelle)

    // 3. Récupérer tous les appels dont la date >= debutSemaine
    const appelsSemaine = await Appel.findAll({
      where: {
        date: {
          [Op.gte]: debutSemaine
        }
      }
    });

    // 4. Récupérer tous les appels (global)
    const appelsTotal = await Appel.findAll();

    // 5. Calculs
    const totalAppelsSemaine = appelsSemaine.length;
    const presencesSemaine = appelsSemaine.filter(a => a.status === true).length;
    const pourcentageSemaine = totalAppelsSemaine === 0 ? 0 : Math.round((presencesSemaine / totalAppelsSemaine) * 100);

    const totalAppels = appelsTotal.length;
    const presencesTotal = appelsTotal.filter(a => a.status === true).length;
    const pourcentageTotal = totalAppels === 0 ? 0 : Math.round((presencesTotal / totalAppels) * 100);
    // judokas distincts sur toute la saison
    const judokasDistinctsTotal = new Set(appelsTotal.map(a => a.adherentId)).size;

    res.status(200).json({
      semaineTravail,
      dateDebutSemaine: debutSemaine,
      pourcentageSemaine,
      presencesSemaine,
      totalAppelsSemaine,
      pourcentageTotal,
      presencesTotal,
      totalAppels,
      judokasDistinctsTotal

    });

  } catch (error) {
    console.error('Erreur lors du calcul des stats de semaine de travail :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});

function getISOWeek(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}


router.get('/presence_par_dojo', async (req, res) => {
  try {
    const appels = await Appel.findAll({
  include: [
    {
      model: Adherent,
      include: [
        {
          model: Dojo,
          attributes: ['id', 'nom'],
        }
      ],
      attributes: ['id', 'nom', 'prenom', 'dojoId', 'categorie_age']
    }
  ]
});

let stats = {};

appels.forEach(appel => {
  const dojoId = appel.Adherent?.dojoId ?? appel.id;
const dojoName = appel.Adherent?.Dojo?.nom ?? appel.id;
const categorie = appel.Adherent?.categorie_age ?? appel.id;


  if (!stats[dojoId]) {
    stats[dojoId] = {
      dojoName: dojoName, // <-- Ici on mémorise le nom du dojo
      totalAppels: 0,
      presences: 0,
      categories: {}
    };
  }

  stats[dojoId].totalAppels++;
  if (appel.status === true) stats[dojoId].presences++;

  // Statistiques par catégorie d'âge
  if (!stats[dojoId].categories[categorie]) {
    stats[dojoId].categories[categorie] = { totalAppels: 0, presences: 0 };
  }

  stats[dojoId].categories[categorie].totalAppels++;
  if (appel.status === true) stats[dojoId].categories[categorie].presences++;
});

// Transformation en tableau avec pourcentages
const result = Object.keys(stats).map(dojoId => {
  const dojoStats = stats[dojoId];
  const pourcentageTotal = dojoStats.totalAppels === 0 ? 0 : Math.round((dojoStats.presences / dojoStats.totalAppels) * 100);

  const categories = Object.keys(dojoStats.categories).map(cat => {
    const catStats = dojoStats.categories[cat];
    const pourcentageCat = catStats.totalAppels === 0 ? 0 : Math.round((catStats.presences / catStats.totalAppels) * 100);

    return {
      categorie_age: cat,
      pourcentage: pourcentageCat
    };
  });

  return {
    dojoId: parseInt(dojoId),
    dojoName: dojoStats.dojoName, // <-- On l’utilise ici
    pourcentageTotal,
    categories
  };
});



    res.status(200).json(result);
  } catch (error) {
    console.error('Erreur lors du calcul des stats par dojo :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});





router.get('/group_semaine_travail', async (req, res) => {
  try {
    // On récupère toutes les dates + status + judoka_id, triées par date
    const appels = await Appel.findAll({
      attributes: ['date', 'status', 'adherentId'], // <-- judoka_id nécessaire
      order: [['date', 'ASC']]
    });

    if (appels.length === 0) {
      return res.status(200).json([]);
    }

    let semaines = [];
    let firstDate = new Date(appels[0].getDataValue('date'));
    let currentWeekISO = getISOWeek(firstDate);

    let currentSemaine = {
      semaineTravail: 1,
      semaineISO: currentWeekISO,
      dateDebut: firstDate.toISOString().split('T')[0],
      dates: [firstDate.toISOString().split('T')[0]],
      totalAppels: 1,
      totalPresents: appels[0].status === true || appels[0].status === 1 ? 1 : 0,
      judokas: new Set([appels[0].adherentId]) // ensemble pour éviter les doublons
    };

    for (let i = 1; i < appels.length; i++) {
      const appel = appels[i];
      const currentDate = new Date(appel.getDataValue('date'));
      const weekISO = getISOWeek(currentDate);

      if (weekISO !== currentWeekISO) {
        // On change de semaine → on calcule totalJudokasDistincts
        currentSemaine.totalJudokasDistincts = currentSemaine.judokas.size;
        delete currentSemaine.judokas; // on n'envoie pas l'ensemble brut
        semaines.push(currentSemaine);

        // Nouvelle semaine
        currentSemaine = {
          semaineTravail: currentSemaine.semaineTravail + 1,
          semaineISO: weekISO,
          dateDebut: currentDate.toISOString().split('T')[0],
          dates: [currentDate.toISOString().split('T')[0]],
          totalAppels: 1,
          totalPresents: appel.status === true || appel.status === 1 ? 1 : 0,
          judokas: new Set([appel.adherentId])
        };
        currentWeekISO = weekISO;
      } else {
        // Même semaine
        const dateStr = currentDate.toISOString().split('T')[0];
        if (!currentSemaine.dates.includes(dateStr)) {
          currentSemaine.dates.push(dateStr);
        }
        currentSemaine.totalAppels++;
        if (appel.status === true || appel.status === 1) {
          currentSemaine.totalPresents++;
        }
        currentSemaine.judokas.add(appel.adherentId);
      }
    }

    // Dernière semaine
    currentSemaine.totalJudokasDistincts = currentSemaine.judokas.size;
    delete currentSemaine.judokas;
    semaines.push(currentSemaine);

    res.status(200).json(semaines);
  } catch (error) {
    console.error('Erreur lors du groupement par semaines ISO :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});




router.get('/get_absences_consecutives', async (req, res) => {
  try {

    let firstDate = new Date();
    let currentWeekISO = getISOWeek(firstDate);
    console.log("week",currentWeekISO)
    // Récupérer tous les appels groupés par adherentId et coursId, triés par id DESC
    const appels = await Appel.findAll({
      where: { 	appel_deja_comptabilise: 0 },  
      include: [
        {
          model: Adherent,
          include: [
            {
              model: Dojo,
              attributes: ['id', 'nom'],
            }
          ]
        },
        {
          model: Cours
        }
      ],
      order: [
        ['adherentId', 'ASC'],
        ['semaine', 'ASC'],
        ['date', 'ASC']
      ]
    });

    // Regrouper les appels par adherentId + coursId
    const groupedAppels = {};
    appels.forEach(appel => {
      const key = `${appel.adherentId} `;
      if (!groupedAppels[key]) {
        groupedAppels[key] = [];
      }
      groupedAppels[key].push(appel);
    });

    // Détecter les absences consécutives
    const result = [];

   Object.values(groupedAppels).forEach(appelGroup => {
  const weeksWithAbsences = new Set();

  appelGroup.forEach(appel => {
    if (appel.status === false && appel.semaine) {
      weeksWithAbsences.add(appel.semaine);
    }
  });

  const absencesArray = Array.from(weeksWithAbsences);
const maxAbsenceWeek = absencesArray.length > 0 ? Math.max(...absencesArray) : null;


  // Si on a 2 semaines distinctes d'absence
  if (weeksWithAbsences.size >= 2 && currentWeekISO>maxAbsenceWeek) {
    // on récupère tous les appels absents pour info
    const absences = appelGroup.filter(a => a.status === false);

    result.push({
      adherent: appelGroup[0].Adherent,
      cours: appelGroup[0].Cours,
      semaines_absentes: Array.from(weeksWithAbsences),
      absences: absences
    });
  }
});


    res.status(200).json(result);
  } catch (error) {
    console.error('Erreur lors de la récupération des absences consécutives :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});






router.get('/get_historique', async (req, res) => {
  try {
  let firstDate = new Date();
  let currentWeekISO = getISOWeek(firstDate);
  console.log("week", currentWeekISO);

  // Récupérer les appels pertinents
  const appels = await Appel.findAll({
    include: [
        {
          model: Adherent,
          include: [
            {
              model: Dojo,
              attributes: ['id', 'nom'],
            }
          ]
        }
      ],
    where: {
      appel_deja_comptabilise: false,
      semaine: { [Op.ne]: null },
      titre_semaine: { [Op.ne]: null },
    },
    order: [
      ['adherentId', 'ASC'],
      ['date', 'ASC']
    ]
  });

  // Grouper par adherent puis par semaine
  const groupedParAdherent = {};

  appels.forEach(appel => {
    const adherentId = appel.adherentId;

    if (!groupedParAdherent[adherentId]) {
      groupedParAdherent[adherentId] = {
        adherent: appel.Adherent,
        semaines: {} // clé = semaine
      };
    }
 const date = new Date(appel.date);
    const annee = date.getFullYear();
  const semaine = appel.semaine;

  // clé unique année + semaine
  const semaineKey = `${annee}-${semaine}`;

    if (!groupedParAdherent[adherentId].semaines[semaineKey]) {
      groupedParAdherent[adherentId].semaines[semaineKey] = {
        semaine: semaine,
        appels: []
      };
    }

    groupedParAdherent[adherentId].semaines[semaineKey].appels.push(appel);
  });

  // Filtrer selon les absences
  const filteredGrouped = {};

  Object.entries(groupedParAdherent).forEach(([adherentId, data]) => {
    const semaines = Object.values(data.semaines);

    let numero_semaine_max = 0;
    let nombre_semaines_absences = 0;
    let max_semaines_absences = 0;

    semaines.forEach(group => {
      numero_semaine_max = Math.max(numero_semaine_max, group.semaine);
      const semaine_absente = group.appels.every(appel => appel.status === false);
      if (semaine_absente) {
        nombre_semaines_absences += 1;
        max_semaines_absences = Math.max(
          max_semaines_absences,
          nombre_semaines_absences
        );
      } else {
        nombre_semaines_absences = 0;
      }

     
    });

    if (
      (max_semaines_absences === 2 ) ||
      (max_semaines_absences > 2)
    ) {
      filteredGrouped[adherentId] = {
        adherent: data.adherent,
        total:max_semaines_absences,
        semaines: semaines
      };
    }
  });

  res.status(200).json(filteredGrouped);

} catch (error) {
  console.error('Erreur lors de la récupération des absences consécutives :', error);
  res.status(500).json({ message: 'Erreur serveur', error: error.message });
}

});



router.get('/get_historique_by_adherent/:id', async (req, res) => {
  try {

     let firstDate = new Date();
    let currentWeekISO = getISOWeek(firstDate);
    console.log("week",currentWeekISO)
    // Récupérer tous les appels groupés par adherentId par date et avec la semaine
    const id = req.params.id;
    const appels = await Appel.findAll({
      where: {
        adherentId:id,
          appel_deja_comptabilise:false,
        semaine: { [Op.ne]: null },          
        titre_semaine: { [Op.ne]: null },
      }
      ,
      order: [
        ['adherentId', 'ASC'],
        ['date', 'ASC'],
        ['semaine', 'ASC'],
        
      ]
    });

  

    const groupedAppels = {};

  // On parcourt tous les appels
  appels.forEach(appel => {
    const adherentKey = `${appel.adherentId} ${appel.semaine}`;
    if (!groupedAppels[adherentKey]) {
      groupedAppels[adherentKey] = [];
    }

    // Chercher si on a déjà un groupe pour cette semaine
    let semaineGroup = groupedAppels[adherentKey].find(g => g.semaine === appel.semaine);

    if (!semaineGroup) {
      semaineGroup = { semaine: appel.semaine, appels: [] };
      groupedAppels[adherentKey].push(semaineGroup);
    }

    // Ajouter l'appel dans le groupe semaine
    semaineGroup.appels.push(appel);
  });

  let numero_semaine_max = 0;
let nombre_semaines_absences = 0;
let max_semaines_absences = 0;

Object.values(groupedAppels).forEach(semaineGroups => {
  semaineGroups.forEach(group => {
    const semaine = group.semaine;
    numero_semaine_max = Math.max(numero_semaine_max, semaine);

    const appels = group.appels;

    // semaine absente si TOUS les appels sont false
    const semaine_absente = appels.every(appel => appel.alert === true);

    if (semaine_absente) {
      nombre_semaines_absences += 1;
      max_semaines_absences = Math.max(
        max_semaines_absences,
        nombre_semaines_absences
      );
    } else {
      nombre_semaines_absences = 0;
    }

    console.log(
      "semaine", semaine,
      "absences consécutives", nombre_semaines_absences,
      "max", max_semaines_absences
    );
  });
});

console.log("MAX semaines d'absence consécutives :", max_semaines_absences);


  // Comparaison avec la semaine actuelle
  //if (max_semaines_absences === 2 && numero_semaine_max < currentWeekISO) {
  if (max_semaines_absences === 2 ) {
    console.log("2 absences avant cette semaine", max_semaines_absences);
    //on envoi
  } 
  else if (max_semaines_absences === 2 ) {
  //else if (max_semaines_absences === 2 && numero_semaine_max >= currentWeekISO) {
    console.log("plus de 2 absences mais on attend la semaine prochaine", nombre_semaines_absences);
    //on envoie rien
  }
  else if (max_semaines_absences > 2) {
    console.log("plus de 2 absences", max_semaines_absences);
    //on envoi 
  }


    

    res.status(200).json(groupedAppels);
  } catch (error) {
    console.error('Erreur lors de la récupération des absences consécutives :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});

router.get('/update_semaine_appels', async (req, res) => {
  try {

    const DEBUT_SAISON = moment("2025-12-01");

    let totalTraites = 0;
    const BATCH_SIZE = 200;

    // ===== FONCTION SAISON (une seule fois) =====
    function calculerSaison(date) {
      const annee = date.year();
      const mois = date.month() + 1;

      if (mois >= 12) {
        return `${annee}-${annee + 1}`;
      } else {
        return `${annee - 1}-${annee}`;
      }
    }

    while (true) {

      const appels = await Appel.findAll({
        where: {
          [Op.or]: [
            { semaine: 0 },
            { titre_semaine: "" },
            { titre_semaine: null },
            { saison: "" },
            { saison: null }
          ],
        },
        order: [['id', 'ASC']],
        limit: BATCH_SIZE,
        raw: true
      });

      if (appels.length === 0) break;

      const updates = appels.map(appel => {

        if (!appel.date) return null;

        const date = moment(appel.date).locale('fr');

        // ===== 1) SAISON DYNAMIQUE =====
        const saison = calculerSaison(date);

        // ===== 2) SEMAINE CONTINUE =====
        const diffSemaines = date.diff(DEBUT_SAISON, 'weeks');
        const semaine = diffSemaines + 1;

        // ===== 3) TIMESTAMP DU LUNDI =====
        const debutSemaine = date.clone().startOf('isoWeek');
        const timestamp = debutSemaine.unix();

        // ===== 4) TITRE =====
        const titre_semaine =
          `Semaine ${semaine} – ${date.format('MMMM YYYY')}`;

        return Appel.update(
          { semaine, titre_semaine, timestamp, saison },
          { where: { id: appel.id } }
        );

      }).filter(Boolean);

      await Promise.all(updates);

      totalTraites += appels.length;

      await new Promise(r => setTimeout(r, 50));
    }

    res.json({
      message: `${totalTraites} appels mis à jour.`,
    });

  } catch (error) {
    console.error('Erreur update_semaine_appels :', error);
    res.status(500).json({ error: error.message });
  }
});



router.get('/get_stats_profs/:id', async (req, res) => {
  try {
    const data = await profStatsService.getStatsByProf(req.params.id);
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});


//stats pour chque cours
router.get('/get_stats_profs/:id', async (req, res) => {
  try {

    const profId = parseInt(req.params.id);

    if (isNaN(profId)) {
      return res.status(400).json({
        message: "ID prof invalide"
      });
    }

    const data = await getStatsByProf(profId);

    res.json(data);

  } catch (e) {

    console.error("Erreur stats prof:", e);

    res.status(500).json({
      error: e.message
    });
  }
});

//stats globel pour tout les cours
router.get('/get_stats_profs/:id/global', async (req, res) => {
  try {

    const profId = parseInt(req.params.id);

    if (isNaN(profId)) {
      return res.status(400).json({
        message: "ID prof invalide"
      });
    }

    const data = await getGlobalRatesByProf(profId);

    res.json(data);

  } catch (e) {

    console.error("Erreur taux global prof:", e);

    res.status(500).json({
      error: e.message
    });
  }
});



//creer une route get_stats_profs (id prof) qui prends les cours du prof


// http://localhost:3000/api/dojo_cours/get_cours/1  les profs sont dans utilisateurs

// prends les cours du prof

//http://localhost:3000/api/adherents/get_appels

// tous les appels de ces cours par date (semaine actuelle et passee)

// compter les presences
// Récupérer TOUS les appels sans filtre
router.get('/get_all_appels', async (req, res) => {
  try {
    const appels = await Appel.findAll({
      include: [
        {
          model: Adherent,
          attributes: ['id', 'nom', 'prenom']
        },
        {
          model: Cours,
          attributes: ['id', 'jour', 'heure']
        }
      ],
      order: [
        ['timestamp', 'ASC'],   // tri principal
        ['date', 'ASC']         // sécurité
      ]
    });

    res.status(200).json(appels);

  } catch (error) {
    console.error('Erreur get_all_appels :', error);
    res.status(500).json({
      message: 'Erreur serveur',
      error: error.message
    });
  }
});

router.post('/comptabiliser_absences', async (req, res) => {

try {

  const { saison, adherentId } = req.body;

  const where = {
    saison
  };

  if (adherentId) {
    where.adherentId = adherentId;
  }

  // 1) Récupérer les appels
  const appels = await Appel.findAll({
    where,
    order: [
      ['adherentId', 'ASC'],
      ['timestamp', 'ASC']
    ]
  });

  // 2) Grouper par adherent + semaine
  const groupes = {};

  for (const a of appels) {

    const key = `${a.adherentId}-${a.timestamp}`;

    if (!groupes[key]) {
      groupes[key] = {
        appels: [],
        aUneAlerte: false
      };
    }

    groupes[key].appels.push(a);

    if (a.alert === true) {
      groupes[key].aUneAlerte = true;
    }
  }

  // 3) Détecter semaines absentes
  let totalUpdates = 0;

  for (const g of Object.values(groupes)) {

    // 👉 Semaine absente
    if (g.aUneAlerte) {

      for (const appel of g.appels) {

        if (!appel.alert) {

          await appel.update({ alert: true });
          totalUpdates++;
        }
      }
    }
  }

  res.json({
    message: `${totalUpdates} appels mis à jour`,
    total: totalUpdates
  });

} catch (e) {

  res.status(500).json({ error: e.message });
}

});



module.exports = router;