const express = require('express');
const db = require('../db');
const router = express.Router();
const Parametre = db.Parametre;
const { Op } = require('sequelize');






// =======================
// CRÉER un paramètre
// =======================
router.post('/add_parametre', async (req, res) => {
    try {
        const { nom, valeur } = req.body;
        const nouveauParam = await Parametre.create({
            nom,
            valeur,
            DateCreation: new Date(),
            DateModification: new Date()
        });
        res.status(201).json(nouveauParam);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Erreur serveur', error: error.message });
    }
});

// =======================
// LIRE tous les paramètres
// =======================
router.get('/get_parametres', async (req, res) => {
    try {
        const { search } = req.query;
        let where = {};
        if (search) {
            where.nom = { [Op.like]: `%${search}%` };
        }
        const parametres = await Parametre.findAll({ where, order: [['id', 'ASC']] });
        res.json(parametres);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Erreur serveur', error: error.message });
    }
});

// =======================
// LIRE un paramètre par ID
// =======================
router.get('/get_parametre/:id', async (req, res) => {
    try {
        const param = await Parametre.findByPk(req.params.id);
        if (!param) return res.status(404).json({ message: 'Paramètre non trouvé' });
        res.json(param);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Erreur serveur', error: error.message });
    }
});

// =======================
// METTRE À JOUR un paramètre
// =======================
router.put('/update_parametre/:id', async (req, res) => {
    try {
        const { nom, valeur } = req.body;
        const param = await Parametre.findByPk(req.params.id);
        if (!param) return res.status(404).json({ message: 'Paramètre non trouvé' });

        param.nom = nom ?? param.nom;
        param.valeur = valeur ?? param.valeur;
        param.DateModification = new Date();

        await param.save();
        res.json(param);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Erreur serveur', error: error.message });
    }
});

// =======================
// SUPPRIMER un paramètre
// =======================
router.delete('/delete_parametre/:id', async (req, res) => {
    try {
        const param = await Parametre.findByPk(req.params.id);
        if (!param) return res.status(404).json({ message: 'Paramètre non trouvé' });

        await param.destroy();
        res.json({ message: 'Paramètre supprimé avec succès' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Erreur serveur', error: error.message });
    }
});





module.exports = router;