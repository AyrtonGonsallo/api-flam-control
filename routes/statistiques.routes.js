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

const { Sequelize,  } = require('sequelize');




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
      where: { alert: 0 },  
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
      alert: false,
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
        alert:false,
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
    const semaine_absente = appels.every(appel => appel.status === false);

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
    // Récupérer 100 appels avec semaine ou titre_semaine vide
    const appels = await Appel.findAll({
      where: {
        [Op.or]: [
          { semaine: 0 },
          { titre_semaine: null },
        ],
      },
      order: [['id', 'ASC']],
      limit: 100,
    });

    if (appels.length === 0) {
      return res.json({ message: "Aucun appel restant à traiter." });
    }

    for (const appel of appels) {
      if (!appel.date) continue;

      const date = moment(appel.date).locale('fr'); // mettre en français

      // Calculer la semaine réelle dans l'année
      // Ici on prend la semaine ISO (lundi = début de semaine)
      const semaine = date.isoWeek(); 

      // Titre semaine, par exemple "Semaine 50 - Décembre 2025"
      const titre_semaine = `Semaine ${semaine} - ${date.format('MMMM YYYY')}`;

      // Mettre à jour l'appel
      await appel.update({
        semaine,
        titre_semaine,
      });
    }

    res.json({
      message: `${appels.length} appels mis à jour avec la semaine.`,
    });

  } catch (error) {
    console.error('Erreur update_semaine_appels :', error);
    res.status(500).json({ error: error.message });
  }
});


//creer une route get_stats_profs (id prof) qui prends les cours du prof


// http://localhost:3000/api/dojo_cours/get_cours/1  les profs sont dans utilisateurs

// prends les cours du prof

//http://localhost:3000/api/adherents/get_appels

// tous les appels de ces cours par date (semaine actuelle et passee)

// compter les presences

module.exports = router;