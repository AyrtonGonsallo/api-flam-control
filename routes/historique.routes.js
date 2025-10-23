const express = require('express');
const db = require('../db');
const router = express.Router();
const EmailAvertissement = db.EmailAvertissement;





router.get('/historique_des_emails', async (req, res) => {
  try {
    // Récupère tous les emails avec status = 1, triés par date d'envoi décroissante
    const avertissements = await EmailAvertissement.findAll({
      where: { status: 1 },
      order: [['date', 'DESC']] // ou 'dateEnvoi' selon ton champ
    });

    // Si aucun résultat
    if (avertissements.length === 0) {
      return res.status(200).json({ message: 'Aucun email trouvé', data: [] });
    }

    // Réponse JSON
    res.status(200).json({
      message: 'Historique des emails récupéré avec succès',
      data: avertissements
    });
  } catch (error) {
    console.error('Erreur lors de la récupération de l\'historique des emails :', error);
    res.status(500).json({
      message: 'Erreur serveur',
      error: error.message
    });
  }
});





module.exports = router;