const express = require('express');
const db = require('../db');
const router = express.Router();
const Dojo = db.Dojo;
const Utilisateur = db.Utilisateur;
const Cours = db.Cours;
const Adherent = db.Adherent;
const CoursAdherent = db.CoursAdherent;
const Appel = db.Appel;
const { Op } = require('sequelize');
const multer = require('multer');
const xlsx = require('xlsx');
const upload = multer({ dest: 'uploads/' });
const { Sequelize,  } = require('sequelize');

router.post('/add_adherent', async (req, res) => {
  try {
    const {
      nom,
      prenom,
      email,
      telephone,
      date_inscription,
      dojoId,
      categorie_age,
      coursIds // tableau d'IDs de cours : [1, 2, 3]
    } = req.body;

    // Créer l'adhérent
    const newAdherent = await Adherent.create({
      nom,
      prenom,
      email,
      telephone,
      date_inscription,
      dojoId,
      categorie_age
    });

    // Associer aux cours si des cours sont fournis
    if (Array.isArray(coursIds) && coursIds.length > 0) {
      await newAdherent.setCours(coursIds); // setCours est généré automatiquement par Sequelize
    }

    // Renvoyer l'adhérent avec ses cours associés (optionnel)
    const adherentWithCours = await Adherent.findByPk(newAdherent.id, {
      include: ['Cours'] // ou le modèle si nommé explicitement
    });

    res.status(201).json(adherentWithCours);
  } catch (error) {
    console.error('Erreur POST /add_adherent:', error);
    res.status(400).json({
      error: 'Erreur lors de la création de l’adhérent',
      details: error.message
    });
  }
});


router.get('/get_adherents', async (req, res) => {
  try {
    const adherents = await Adherent.findAll({
      include: [
        {
          model: Cours,
          through: { attributes: [] }, // pour ne pas afficher CoursAdherent
        },
        {
          model: Dojo,
          attributes: ['id', 'nom']     // facultatif si tu veux afficher le dojo
        }
      ]
    });

    res.status(200).json(adherents);
  } catch (error) {
    console.error('Erreur lors de la récupération des adhérents :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});

router.get('/get_adherents_by_dojo/:dojo_id', async (req, res) => {
  try {

    const dojoId = req.params.dojo_id;   // ✔️ CORRECT

    if (!dojoId) {
      return res.status(400).json({ error: "Paramètre dojoId manquant" });
    }
    const adherents = await Adherent.findAll({
      where: { dojoId:dojoId }, 
      include: [
        {
          model: Cours,
          through: { attributes: [] }, // pour ne pas afficher CoursAdherent
        },
        {
          model: Dojo,
          attributes: ['id', 'nom']     // facultatif si tu veux afficher le dojo
        }
      ]
    });

    res.status(200).json(adherents);
  } catch (error) {
    console.error('Erreur lors de la récupération des adhérents :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});



router.get('/get_adherent/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const adherent = await Adherent.findByPk(id, {
      include: [
        {
          model: Cours,
          through: { attributes: [] }
        },
        {
          model: Dojo,
          attributes: ['id', 'nom']
        }
      ]
    });

    if (!adherent) {
      return res.status(404).json({ message: 'Adhérent non trouvé.' });
    }

    res.status(200).json(adherent);
  } catch (error) {
    console.error('Erreur lors de la récupération de l’adhérent :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});


router.put('/edit_adherent/:id', async (req, res) => {
  const { id } = req.params;
  const {
    nom,
    prenom,
    email,
    telephone,
    date_inscription,
    dojoId,
    categorie_age,
    coursIds // tableau de IDs de cours à associer
  } = req.body;

  try {
    const adherent = await Adherent.findByPk(id);

    if (!adherent) {
      return res.status(404).json({ message: 'Adhérent non trouvé.' });
    }

    // Mettre à jour les données principales
    await adherent.update({
      nom,
      prenom,
      email,
      telephone,
      date_inscription,
      dojoId,
      categorie_age
    });

    // Mettre à jour l'association avec les cours (via la table de liaison)
    if (Array.isArray(coursIds)) {
      await adherent.setCours(coursIds);
    }

    // Recharger avec les relations
    const updated = await Adherent.findByPk(id, {
      include: [
        {
          model: Cours,
          through: { attributes: [] }
        },
        {
          model: Dojo,
          attributes: ['id', 'nom']
        }
      ]
    });

    res.status(200).json(updated);
  } catch (error) {
    console.error('Erreur lors de la modification de l’adhérent :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});

router.get('/adherents_by_cours/:coursId', async (req, res) => {
  const { coursId } = req.params;

  try {
    const cours = await Cours.findByPk(coursId, {
      include: [
        {
          model: Adherent,
          through: { attributes: [] },
          include: [
            {
              model: Dojo,
              attributes: ['id', 'nom']
            }
          ]
        }
      ],
    });

    if (!cours) {
      return res.status(404).json({ message: 'Cours non trouvé.' });
    }

    res.status(200).json(cours.Adherents); // ou cours.getAdherents() si besoin
  } catch (error) {
    console.error('Erreur lors de la récupération des adhérents par cours :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});



router.get('/adherents_by_teacher/:userId', async (req, res) => {
  const { userId } = req.params;

  try {
    // 1️⃣ Récupérer le professeur avec ses cours
    const utilisateur = await Utilisateur.findOne({
      where: { id: userId },
      include: [
        {
          model: Cours,
          include: [
            {
              model: Adherent,
              through: { attributes: [] }, // pour enlever le through de l'association many-to-many
              include: [
                {
                  model: Dojo,
                  attributes: ['id', 'nom']
                }
              ]
            }
          ]
        }
      ]
    });

    if (!utilisateur) {
      return res.status(404).json({ message: 'Professeur non trouvé.' });
    }

    const cours = utilisateur.Cours;

    // 2️⃣ Récupérer tous les adhérents de tous les cours
    const allAdherents = [];
    cours.forEach(c => {
      if (c.Adherents && c.Adherents.length > 0) {
        allAdherents.push(...c.Adherents);
      }
    });

    // 3️⃣ Optionnel : retirer les doublons si un adhérent est dans plusieurs cours
    const uniqueAdherentsMap = {};
    allAdherents.forEach(a => {
      uniqueAdherentsMap[a.id] = a;
    });
    const uniqueAdherents = Object.values(uniqueAdherentsMap);

    res.status(200).json(uniqueAdherents);
  } catch (error) {
    console.error('Erreur lors de la récupération des adhérents du professeur :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});

const joursMap = {
  "Dimanche": 0,
  "Lundi": 1,
  "Mardi": 2,
  "Mercredi": 3,
  "Jeudi": 4,
  "Vendredi": 5,
  "Samedi": 6
};

// fonction pour obtenir la date du prochain jour correspondant au nom du cours
function getDateCours(jourStr) {
  const targetDay = joursMap[jourStr];
  if (targetDay === undefined) throw new Error("Jour invalide");

  const now = new Date();
  const todayDay = now.getDay();

  // calcul de la différence (peut être négatif si déjà passé cette semaine)
  const diff = targetDay - todayDay;

  const dateCours = new Date();
  dateCours.setDate(now.getDate() + diff);

  return dateCours.toISOString().split('T')[0]; // format YYYY-MM-DD
}

router.get('/get_course_date/:coursId', async (req, res) => {
  const { coursId } = req.params;
  

  try {
    const cours = await Cours.findByPk(coursId, {
      include: [
        {
          model: Adherent,
          through: { attributes: [] },
          include: [
            {
              model: Dojo,
              attributes: ['id', 'nom'],
            }
          ]
        }
      ],
    });

    if (!cours) {
      return res.status(404).json({ message: 'Cours non trouvé.' });
    }
    const today = getDateCours(cours.jour);
       res.status(200).json({"date":today});
  } catch (error) {
    console.error('Erreur lors de la récupération/création des appels :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});

router.get('/adherents_by_cours_with_appels/:coursId', async (req, res) => {
  const { coursId } = req.params;
  

  try {
    const cours = await Cours.findByPk(coursId, {
      include: [
        {
          model: Adherent,
          through: { attributes: [] },
          include: [
            {
              model: Dojo,
              attributes: ['id', 'nom'],
            }
          ]
        }
      ],
    });

    if (!cours) {
      return res.status(404).json({ message: 'Cours non trouvé.' });
    }
    const today = getDateCours(cours.jour);
    

    const adherents = cours.Adherents;

    // Récupération des appels existants pour la date d'aujourd'hui
    const appelsExistants = await Appel.findAll({
      where: {
        coursId: coursId,
        date: today,
        adherentId: {
          [Op.in]: adherents.map(a => a.id),
        },
      }
    });

    // Création d'une map pour les appels existants
    const appelMap = {};
    appelsExistants.forEach(appel => {
      appelMap[appel.adherentId] = appel;
    });

    // Création d'appels absents manquants
    for (const adherent of adherents) {
      if (!appelMap[adherent.id]) {
        const nouvelAppel = await Appel.create({
          date: today,
          status: false,
          alert:false,
          coursId: coursId,
          adherentId: adherent.id
        });
        appelMap[adherent.id] = nouvelAppel;
      }
    }

    // ✅ Récupérer les appels ponctuels du même cours, même jour
    const appelsPonctuels = await Appel.findAll({
      where: {
        coursId: coursId,
        date: today,
        type: "ponctuel"
      },
      include: [
        { model: Adherent },
        { model: Cours }
      ],
      order: [['adherentId', 'ASC']]
    });

    // Optionnel : tu peux les fusionner avec appelMap si besoin
    appelsPonctuels.forEach(appel => {
      appelMap[appel.adherentId] = appel; // remplace / écrase l'appel normal
    });

    // ✅ Construction de la réponse
    let result = adherents.map(adherent => ({
      adherent,
      appel: appelMap[adherent.id],
    }));

    // ✅ Ajouter les adhérents ponctuels non-inscrits au cours
    appelsPonctuels.forEach(appel => {
      // si l'adhérent n'est pas déjà dans le cours
      if (!appelMap[appel.adherentId] || !adherents.find(a => a.id === appel.adherentId)) {

        result.push({
          adherent: appel.Adherent, // vient du include
          appel
        });
      }
    });


    res.status(200).json(result);
  } catch (error) {
    console.error('Erreur lors de la récupération/création des appels :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});


router.post('/create_adherents_by_cours_with_appels', async (req, res) => {
  const { coursId, date } = req.body; // récupère date et coursId depuis POST

  if (!coursId || !date) {
    return res.status(400).json({ message: 'coursId et date requis.' });
  }

  try {
    const cours = await Cours.findByPk(coursId, {
      include: [
        {
          model: Adherent,
          through: { attributes: [] },
          include: [
            {
              model: Dojo,
              attributes: ['id', 'nom'],
            }
          ]
        }
      ],
    });

    if (!cours) {
      return res.status(404).json({ message: 'Cours non trouvé.' });
    }

    const adherents = cours.Adherents;

    // Récupération des appels existants pour la date donnée
    const appelsExistants = await Appel.findAll({
      where: {
        coursId: coursId,
        date: date,
        adherentId: {
          [Op.in]: adherents.map(a => a.id),
        },
      }
    });

    const appelMap = {};
    appelsExistants.forEach(appel => {
      appelMap[appel.adherentId] = appel;
    });

    // Création d'appels manquants
    for (const adherent of adherents) {
      if (!appelMap[adherent.id]) {
        const nouvelAppel = await Appel.create({
          date: date,
          status: false,
          alert:false,
          coursId: coursId,
          adherentId: adherent.id
        });
        appelMap[adherent.id] = nouvelAppel;
      }
    }

    // Récupérer les appels ponctuels du même cours et même jour
    const appelsPonctuels = await Appel.findAll({
      where: {
        coursId: coursId,
        date: date,
        type: "ponctuel"
      },
      include: [
        { model: Adherent },
        { model: Cours }
      ],
      order: [['adherentId', 'ASC']]
    });

    appelsPonctuels.forEach(appel => {
      appelMap[appel.adherentId] = appel;
    });

    // Construction de la réponse
    let result = adherents.map(adherent => ({
      adherent,
      appel: appelMap[adherent.id],
    }));

    // Ajouter les adhérents ponctuels non-inscrits au cours
    appelsPonctuels.forEach(appel => {
      if (!adherents.find(a => a.id === appel.adherentId)) {
        result.push({
          adherent: appel.Adherent,
          appel
        });
      }
    });

    res.status(200).json(result);

  } catch (error) {
    console.error('Erreur lors de la récupération/création des appels :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});



router.post('/add_appel', async (req, res) => {
  const { status, date, adherentId, coursId } = req.body;

  if (typeof status === 'undefined' || !date || !adherentId || !coursId) {
    return res.status(400).json({ message: 'Données incomplètes.' });
  }

  try {
    // Vérifier s'il existe déjà un appel pour ce jour / cours / adhérent
    const existing = await Appel.findOne({
      where: { adherentId, coursId, date }
    });

    if (existing) {
      return res.status(409).json({ message: 'Appel déjà enregistré pour cet élève à cette date.' });
    }

    // Créer le nouvel appel
    const appel = await Appel.create({
      status, date, adherentId, coursId
    });

    res.status(201).json({
      message: 'Appel enregistré avec succès.',
      appel
    });

  } catch (error) {
    console.error('Erreur ajout appel :', error);
    res.status(500).json({ message: 'Erreur serveur.', error: error.message });
  }
});

router.post('/upsert_appel', async (req, res) => {
  const { status, adherentId, coursId } = req.body;

  if (typeof status === 'undefined' || !adherentId || !coursId) {
    console.log(status, adherentId, coursId)
    return res.status(400).json({ message: 'Données incomplètes (status, adherentId, coursId requis).' });
  }


  try {
    const cours = await Cours.findByPk(coursId, {
      include: [
        {
          model: Adherent,
          through: { attributes: [] },
          include: [
            {
              model: Dojo,
              attributes: ['id', 'nom'],
            }
          ]
        }
      ],
    });

    if (!cours) {
      return res.status(404).json({ message: 'Cours non trouvé.' });
    }
    const today = getDateCours(cours.jour);
    // Rechercher un appel existant pour ce jour
    const existingAppel = await Appel.findOne({
      where: { adherentId, coursId, date: today },
    });

    let appel;

    if (existingAppel) {
      // Modifier le status
      existingAppel.status = status;
      await existingAppel.save();
      appel = existingAppel;
    } else {
      // Créer un nouvel appel
      appel = await Appel.create({
        status,
        adherentId,
        coursId,
        alert:false,
        date: today,
      });
    }

    res.status(200).json({
      message: existingAppel ? 'Appel mis à jour.' : 'Appel créé.',
      appel
    });

  } catch (error) {
    console.error('Erreur upsert appel :', error);
    res.status(500).json({ message: 'Erreur serveur.', error: error.message });
  }
});


router.get('/get_appels', async (req, res) => {
  try {
    const appels = await Appel.findAll({
      include: [
        {
          model: Adherent,
        },
        {
          model: Cours,
        }
      ]
    });
    res.status(200).json(appels);
  } catch (error) {
    console.error('Erreur lors de la récupération des appels :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});


router.get('/get_appels/:id', async (req, res) => {
  try {
    const appel = await Appel.findByPk(req.params.id, {
      include: [
        {
          model: Adherent,
        },
        {
          model: Cours,
        }
      ]
    });
    res.status(200).json(appel);
  } catch (error) {
    console.error('Erreur lors de la récupération de l\'appel :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});

router.get('/get_appels_by_cours/:coursId', async (req, res) => {
  const { coursId } = req.params;

  try {
    const appels = await Appel.findAll({
      where: { coursId },  // ✅ filtre par coursId
      include: [
        {
          model: Adherent,
        },
        {
          model: Cours,
        }
      ],
      order: [['date', 'DESC']]
    });

    res.status(200).json(appels);
  } catch (error) {
    console.error('Erreur lors de la récupération des appels :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});


router.get('/get_appels_by_cours_and_date/:coursId/:date', async (req, res) => {
  const { coursId, date } = req.params;

  try {
    const appels = await Appel.findAll({
      where: {
        coursId,
        date  // Sequelize gère correctement les DATEONLY avec des strings 'YYYY-MM-DD'
      },
      include: [
        {
          model: Adherent,
        },
        {
          model: Cours,
        }
      ],
      order: [['adherentId', 'ASC']]
    });

    res.status(200).json(appels);
  } catch (error) {
    console.error('Erreur lors de la récupération des appels :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});



router.get('/get_distincts_appel_dates_by_cours/:coursId', async (req, res) => {
  const { coursId } = req.params;

  try {
    const dates = await Appel.findAll({
      where: { coursId },
      attributes: [
        [Sequelize.fn('DISTINCT', Sequelize.col('date')), 'date']
      ],
      order: [['date', 'DESC']],
      raw: true
    });

    res.status(200).json(dates.map(d => d.date));
  } catch (error) {
    console.error('Erreur lors de la récupération des dates :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});


router.get('/get_appels_by_adherent/:adherentId', async (req, res) => {
  const { adherentId } = req.params;

  try {
    const appels = await Appel.findAll({
      where: { adherentId },  // ✅ filtre par coursId
      include: [
        {
          model: Adherent,
        },
        {
          model: Cours,
        }
      ],
      order: [
        ['semaine', 'DESC'],
        ['date', 'DESC']
      ]
    });

    res.status(200).json(appels);
  } catch (error) {
    console.error('Erreur lors de la récupération des appels :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});


router.delete('/delete_appel/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const appel = await Appel.findByPk(id);
    if (!appel) {
      return res.status(404).json({ message: 'Appel non trouvé.' });
    }

    await appel.destroy();
    res.status(200).json({ message: 'Appel supprimé avec succès.' });
  } catch (error) {
    console.error('Erreur lors de la suppression de l’appel :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});

router.delete('/delete_adherent/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const add = await Adherent.findByPk(id);
    if (!add) {
      return res.status(404).json({ message: 'Appel non trouvé.' });
    }
    const nbappelsSupprimes = await Appel.destroy({
      where: {
        adherentId: id,
      }
    });

    const nbcoursadhSupprimes = await CoursAdherent.destroy({
      where: {
        adherentId: id,
      }
    });

    await add.destroy();
    res.status(200).json({ message: `addhérent supprimé avec succès. Appels(${nbappelsSupprimes}), Cours(${nbcoursadhSupprimes})` });
  } catch (error) {
    console.error('Erreur lors de la suppression de l’adherent :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});

router.delete('/delete_appels_by_cours_and_date', async (req, res) => {
  const { coursId, date } = req.body; // POST ou DELETE avec JSON

  if (!coursId || !date) {
    return res.status(400).json({ message: 'coursId et date requis.' });
  }

  try {
    const nbSupprimes = await Appel.destroy({
      where: {
        coursId: coursId,
        date: date
      }
    });

    res.status(200).json({ 
      message: `${nbSupprimes} appel(s) supprimé(s) avec succès.` 
    });
  } catch (error) {
    console.error('Erreur lors de la suppression des appels :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});


router.put('/edit_appel/:id', async (req, res) => {
  const { id } = req.params;
  const { status, date, adherentId, coursId } = req.body;

  try {
    const appel = await Appel.findByPk(id);

    if (!appel) {
      return res.status(404).json({ message: 'Appel non trouvé.' });
    }

    // Mise à jour des champs
    await appel.update({ status, date, adherentId, coursId });

    res.status(200).json({ message: 'Appel mis à jour.', appel });
  } catch (error) {
    console.error('Erreur lors de la modification de l’appel :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});


router.put('/switch_status_appel/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const appel = await Appel.findByPk(id);

    if (!appel) {
      return res.status(404).json({ message: 'Appel non trouvé.' });
    }

    // Inverser le statut
    const nouveauStatus = !appel.status;

    await appel.update({ status: nouveauStatus });

    res.status(200).json({ message: 'Statut inversé avec succès.', status: nouveauStatus });
  } catch (error) {
    console.error('Erreur lors de l’inversion du statut :', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
});


// Recherche d'adhérents par nom (à partir de 3 caractères)
router.get('/search_adherents', async (req, res) => {
  const { q } = req.query;

  if (!q || q.length < 3) {
    return res.status(400).json({ message: 'Veuillez saisir au moins 3 caractères.' });
  }

  try {
    const adherents = await Adherent.findAll({
      where: {
        [Op.or]: [
          { nom: { [Op.like]: `%${q}%` } },
          { prenom: { [Op.like]: `%${q}%` } }
        ]
      },
      attributes: ['id', 'nom', 'prenom'], // tu peux ajouter d'autres champs si besoin
      limit: 20,
      order: [['nom', 'ASC']]
    });

    res.json(adherents);
  } catch (error) {
    console.error('Erreur recherche adhérents :', error);
    res.status(500).json({ message: 'Erreur serveur.', error: error.message });
  }
});


router.post('/add_appel_ponctuel', async (req, res) => {
  const { status, coursId, adhrerent_id } = req.body;

  if (typeof status === 'undefined' || !adhrerent_id || !coursId ) {
    return res.status(400).json({ message: 'Données incomplètes.' });
  }

  try {
    const cours = await Cours.findByPk(coursId, {
      include: [
        {
          model: Adherent,
          through: { attributes: [] },
          include: [
            {
              model: Dojo,
              attributes: ['id', 'nom'],
            }
          ]
        }
      ],
    });

    if (!cours) {
      return res.status(404).json({ message: 'Cours non trouvé.' });
    }
    const today = getDateCours(cours.jour);

   

    // 3️⃣ Vérifier doublon d'appel
    const existing = await Appel.findOne({
      where: { adherentId: adhrerent_id, coursId, date:today }
    });

    if (existing) {
      return res.status(409).json({
        message: 'Appel déjà enregistré pour cet élève à cette date.'
      });
    }

    // 4️⃣ Créer l'appel ponctuel
    const appel = await Appel.create({
      status,
      date:today,
      adherentId: adhrerent_id,
      coursId,
      alert:false,
      type: 'ponctuel'
    });

    res.status(201).json({
      message: 'Appel ponctuel enregistré avec succès.',
      appel
    });

  } catch (error) {
    console.error('Erreur ajout appel ponctuel :', error);
    res.status(500).json({ message: 'Erreur serveur.', error: error.message });
  }
});


router.post('/creer_adherent_and_add_appel_ponctuel', async (req, res) => {
  const { status, coursId, nom } = req.body;

  if (typeof status === 'undefined' || !nom || !coursId) {
    return res.status(400).json({ message: 'Données incomplètes.' });
  }

  try {
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD

    // Découper nom/prénom
    const fullName = nom.trim().split(' ');
    const firstName = fullName.length > 1 ? fullName.slice(1).join(' ') : '';
    const lastName = fullName[0];

    // Créer l'adhérent
    const newAdherent = await Adherent.create({
      nom: lastName,
      prenom: firstName,
      
    });

    // Vérifier doublon d'appel
    const existing = await Appel.findOne({
      where: { adherentId: newAdherent.id, coursId, date: today }
    });

    if (existing) {
      return res.status(409).json({
        message: 'Appel déjà enregistré pour cet élève à cette date.'
      });
    }

    // Créer l'appel ponctuel
    const appel = await Appel.create({
      status,
      date: today,
      adherentId: newAdherent.id,
      coursId,
      alert:false,
      type: 'ponctuel',
    });

    res.status(201).json({
      message: 'Adhérent créé et appel ponctuel enregistré avec succès.',
      adherent: newAdherent,
      appel
    });

  } catch (error) {
    console.error('Erreur ajout adhérent + appel ponctuel :', error);
    res.status(500).json({ message: 'Erreur serveur.', error: error.message });
  }
});


router.post('/import_adherents', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Fichier manquant' });

  try {
    const workbook = xlsx.readFile(req.file.path);
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows = xlsx.utils.sheet_to_json(sheet);


   for (const row of rows) {
      // Trouver le dojo par nom
      const dojo = await Dojo.findOne({ where: { nom: row.nom_dojo } });
      if (!dojo) {
        console.warn(`Ligne ignorée : dojo introuvable -> ${row.nom_dojo}`);
        continue;
      }

      // Forcer email/telephone en string
      const emailStr = row.email ? String(row.email).trim() : '';
      const telStr = row.telephone ? String(row.telephone).trim() : '';

      let adherent;
      let created = false;

      if (emailStr) {
        // Email existant → findOrCreate pour éviter doublons
        [adherent, created] = await Adherent.findOrCreate({
          where: { email: emailStr },
          defaults: {
            nom: row.nom ? String(row.nom).trim() : '',
            prenom: row.prenom ? String(row.prenom).trim() : '',
            email: emailStr,
            telephone: telStr || null,
            date_inscription: row.date_inscription || null,
            dojoId: dojo.id,
            categorie_age: row.categorie_age ? String(row.categorie_age).trim() : null
          }
        });
      } else {
        // Pas d'email → on crée un nouvel adhérent
        adherent = await Adherent.create({
          nom: row.nom ? String(row.nom).trim() : '',
          prenom: row.prenom ? String(row.prenom).trim() : '',
          email: null,
          telephone: telStr || null,
          date_inscription: row.date_inscription || null,
          dojoId: dojo.id,
          categorie_age: row.categorie_age ? String(row.categorie_age).trim() : null
        });
        created = true;
      }

      console.log(`Adhérent ${created ? 'créé' : 'existant'} : ${row.nom} ${row.prenom} (id=${adherent.id})`);

      // Mettre à jour les cours
      if (row.cours) {
        const coursIds = row.cours
          .toString()
        .replace(/[.;]/g, ',')
          .split(',')
          .map(id => parseInt(id.trim()))
          .filter(Boolean);
        if (coursIds.length) {
          await adherent.setCours(coursIds);
          console.log(`Cours  : ${row.cours}`);
          console.log(`Cours associés : ${coursIds.join(', ')}`);
        } else {
          console.warn(`Aucun cours valide pour ${row.nom} ${row.prenom}`);
        }
      } else {
        console.warn(`Colonne cours vide pour ${row.nom} ${row.prenom}`);
      }
    }




    res.json({ success: true, message: 'Import terminé' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur lors de l\'import' });
  }
});



module.exports = router;