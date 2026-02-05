const AppelService = require('../services/appel.service');


// ====== ANNÉES ======
exports.getAnnees = async (req, res) => {
  try {
    const annees =
      await AppelService.getAnneesDepuisAppels();

    res.json(annees);

  } catch (err) {
    res.status(500).json({
      message: "Erreur récupération années",
      error: err.message
    });
  }
};



const appelService = require('../services/appel.service');

exports.getAppelsByAdherent = async (req, res) => {
  try {
    const { adherentId } = req.params;

    const result = await appelService.getAppelsByAdherent(adherentId);

    res.status(200).json(result);

  } catch (error) {
    console.error('Erreur controller appel :', error);

    res.status(500).json({
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

