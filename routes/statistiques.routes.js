const express = require('express');
const db = require('../db');
const router = express.Router();
const Dojo = db.Dojo;
const Utilisateur = db.Utilisateur;
const Cours = db.Cours;
const Adherent = db.Adherent;
const Appel = db.Appel;
const { Op } = require('sequelize');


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
  const dojoId = appel.Adherent?.dojoId ?? null;
const dojoName = appel.Adherent?.Dojo?.nom ?? null;
const categorie = appel.Adherent?.categorie_age ?? null;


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
    // Récupérer tous les appels groupés par adherentId et coursId, triés par id DESC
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
        },
        {
          model: Cours
        }
      ],
      order: [
        ['coursId', 'ASC'],
        ['adherentId', 'ASC'],
        ['id', 'DESC']
      ]
    });

    // Regrouper les appels par adherentId + coursId
    const groupedAppels = {};
    appels.forEach(appel => {
      const key = `${appel.adherentId}_${appel.coursId}`;
      if (!groupedAppels[key]) {
        groupedAppels[key] = [];
      }
      groupedAppels[key].push(appel);
    });

    // Détecter les absences consécutives
    const result = [];

    Object.values(groupedAppels).forEach(appelGroup => {
      let consecutiveAbsences = [];

      appelGroup.forEach(appel => {
        if (appel.status === false) {
          consecutiveAbsences.push(appel);
        } else {
          if (consecutiveAbsences.length >= 2) {
            result.push({
              adherent: appel.Adherent,
              cours: appel.Cours,
              absences: [...consecutiveAbsences]
            });
          }
          consecutiveAbsences = [];
        }
      });

      // Si la série se termine par des absences
      if (consecutiveAbsences.length >= 2) {
        result.push({
          adherent: appelGroup[0].Adherent,
          cours: appelGroup[0].Cours,
          absences: [...consecutiveAbsences]
        });
      }
    });

    res.status(200).json(result);
  } catch (error) {
    console.error('Erreur lors de la récupération des absences consécutives :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});







module.exports = router;