const adherentService = require('../services/adherent.service');

exports.generateReport = async (req, res) => {
    try {
        const results = await adherentService.getFilteredAdherents(req.query);
        res.status(200).json(results);
    } catch (error) {
        res.status(500).json({ message: "Erreur lors de la génération", error: error.message });
    }
};
exports.getDojoAdherent = async (req, res) => {

  try {

    const { id } = req.params;

    const result = await adherentService.getDojoByAdherentId(id);

    if (!result) {
      return res.status(404).json({
        message: "Adhérent non trouvé"
      });
    }

    res.json(result);

  } catch (err) {

    res.status(500).json({
      message: "Erreur serveur",
      error: err.message
    });

  }
};
