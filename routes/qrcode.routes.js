const express = require('express');
const db = require('../db');
const router = express.Router();
const Adherent = db.Adherent;





// PUT /api/adherents/:id/update_qrcode
router.put('/:id/update_qrcode', async (req, res) => {
  try {
    const { qrcode } = req.body;
    const { id } = req.params;

    const [updated] = await Adherent.update(
      { qrcode },
      { where: { id } }
    );

    if (updated) {
      res.status(200).json({ message: 'QR code mis à jour' });
    } else {
      res.status(404).json({ message: 'Adhérent non trouvé' });
    }
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur', error: err.message });
  }
});






module.exports = router;