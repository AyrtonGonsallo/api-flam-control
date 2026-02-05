const db = require('../db');
const Adherent = db.Adherent;
const Dojo = db.Dojo;
// 🔥 AJOUTEZ CETTE LIGNE pour récupérer l'instance de connexion
const sequelize = db.sequelize; 

const { Op } = require('sequelize');

exports.getFilteredAdherents = async (filters) => {
  const { periodeStart, periodeEnd, dojoId, limit } = filters;
  let whereClause = {};
  
  if (dojoId) {
    whereClause.dojoId = dojoId;
  }

  // Préparation de la condition de date pour la sous-requête SQL
  let dateCondition = "";
  if (periodeStart && periodeEnd) {
    whereClause.date_inscription = { [Op.between]: [periodeStart, periodeEnd] };
    // On s'assure que les dates sont bien formatées pour le SQL brut
    dateCondition = `AND date BETWEEN '${periodeStart}' AND '${periodeEnd}'`;
  }

  return await Adherent.findAll({
    where: whereClause,
    attributes: [
      'id', 
      'nom', 
      'prenom', 
      'date_inscription', 
      'categorie_age',
      //  Utilisation de db.sequelize.literal (ou sequelize.literal)
      [
        sequelize.literal(`(
          SELECT COUNT(*)
          FROM Appel
          WHERE
            Appel.adherentId = Adherent.id
            AND Appel.status = 0
            ${dateCondition}
        )`),
        'nbAbsences'
      ]
    ],
    limit: limit ? parseInt(limit) : 50,
    include: [{ 
        model: Dojo, 
        attributes: ['nom'] 
    }],
    order: [['date_inscription', 'ASC']],
    raw: true,
    nest: true
  });
};
exports.getDojoByAdherentId = async (adherentId) => {

  const adherent = await Adherent.findOne({
    where: { id: adherentId },

    include: [{
      model: Dojo,
      attributes: ['id', 'nom']
    }],

    attributes: ['id', 'nom', 'prenom'],
  });

  if (!adherent) {
    return null;
  }

  return {
    adherentId: adherent.id,
    nom: adherent.nom,
    prenom: adherent.prenom,
    dojo: adherent.Dojo ? {
      id: adherent.Dojo.id,
      nom: adherent.Dojo.nom
    } : null
  };
};
