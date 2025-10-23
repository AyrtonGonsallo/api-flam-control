// cron_absences.js
const db = require('../db');
const Dojo = db.Dojo;
const Utilisateur = db.Utilisateur;
const Cours = db.Cours;
const Adherent = db.Adherent;
const Appel = db.Appel;
const EmailAvertissement = db.EmailAvertissement;
const { Op } = require('sequelize');



(async () => {
  try {
    console.log(`[${new Date().toISOString()}] Lancement du script absences...`);

    const appels = await Appel.findAll({
      include: [
        {
          model: Adherent,
          include: [{ model: Dojo, attributes: ['id', 'nom'] }]
        },
        { model: Cours }
      ],
      order: [
        ['coursId', 'ASC'],
        ['adherentId', 'ASC'],
        ['id', 'DESC']
      ]
    });

    // Regrouper les appels
    const groupedAppels = {};
    appels.forEach(appel => {
      const key = `${appel.adherentId}_${appel.coursId}`;
      if (!groupedAppels[key]) groupedAppels[key] = [];
      groupedAppels[key].push(appel);
    });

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
              cours: appel.Cour,
              absences: [...consecutiveAbsences]
            });
          }
          consecutiveAbsences = [];
        }
      });

      if (consecutiveAbsences.length >= 2) {
        result.push({
          adherent: appelGroup[0].Adherent,
          cours: appelGroup[0].Cour,
          absences: [...consecutiveAbsences]
        });
      }
    });

    // Stocker si pas déjà enregistré
    for (const item of result) {
      const datesAbsences = item.absences.map(a => new Date(a.date));
      const dateDebut = new Date(Math.min(...datesAbsences));
      const dateFin = new Date(Math.max(...datesAbsences));
      const totalAbsences = item.absences.length;

      // Vérifier s'il existe déjà un avertissement pour ce cours/élève qui chevauche
      const dejaExistant = await EmailAvertissement.findOne({
        where: {
          adherentId: item.adherent.id,
          coursId: item.cours.id,
          [Op.or]: [
            {
              // chevauchement : début existant ≤ fin nouvelle ET fin existante ≥ début nouvelle
              datedebut: { [Op.lte]: dateFin },
              dateFin: { [Op.gte]: dateDebut }
            }
          ]
        }
      });

      if (!dejaExistant) {
        await EmailAvertissement.create({
          status: 0,
          date: new Date(), // date d'enregistrement
          adherentId: item.adherent.id,
          adherentNom: `${item.adherent.nom} ${item.adherent.prenom}`,
          adherentEmail: item.adherent.email,
          coursId: item.cours.id,
          coursNom: `${item.cours.jour} ${item.cours.heure}`,
          totalAbscences: totalAbsences,
          datedebut: dateDebut,
          dateFin: dateFin
        });
        console.log(`Ajouté : ${item.adherent.nom} ${item.adherent.prenom} (${item.cours.jour} ${item.cours.heure})`);
      } else {
        console.log(`Ignoré (déjà existant) : ${item.adherent.nom} ${item.adherent.prenom} (${item.cours.jour} ${item.cours.heure})`);
      }
    }

    console.log(`✅ Script terminé.`);
    process.exit(0);

  } catch (error) {
    console.error('❌ Erreur dans le cron absences :', error);
    process.exit(1);
  }
})();