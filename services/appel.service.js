
const db = require('../db');
const { Op } = require('sequelize');
const sequelize = db.sequelize;  


const Appel = db.Appel;
const Adherent = db.Adherent;
const Cours = db.Cours;

class AppelService {

  // ===========================
  // RÉCUPÉRER ANNÉES D’APPELS
  // ===========================
  static async getAnneesDepuisAppels() {

    const result = await Appel.findAll({
      attributes: [
        [sequelize.fn('YEAR', sequelize.col('date')), 'annee']
      ],
      group: ['annee'],
      order: [[sequelize.literal('annee'), 'DESC']],
      raw: true
    });

    return result
      .map(r => r.annee)
      .filter(a => a !== null);
  }



  // ===========================
  // NOMBRE D’ABSENCES
  // ===========================
static async getNombreAbsences(adherentId, periodeStart = null, periodeEnd = null) {

  // 1️⃣ Vérifier existence
  const adherent = await Adherent.findByPk(adherentId);

  if (!adherent) {
    throw new Error("ADHERENT_NOT_FOUND");
  }

  // 2️⃣ Construire le where dynamique
  const where = {
    adherentId: adherentId,
    status: false      // absent
  };

  // 🔥 FILTRE PAR PÉRIODE SI FOURNIE
  if (periodeStart && periodeEnd) {
    where.date = {
      [Op.between]: [periodeStart, periodeEnd]
    };
  }

  // 3️⃣ Compter absences
  const nbAbsences = await Appel.count({ where });

  return {
    adherent: {
      id: adherent.id,
      nom: adherent.nom,
      prenom: adherent.prenom
    },
    nbAbsences
  };
}













static async getAppelsByAdherent(adherentId) {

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
        ['date', 'DESC'],
        ['timestamp', 'DESC'],
      ]
    });

    return appels;
}

}

module.exports = AppelService;
