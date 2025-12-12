// db.js
const { Sequelize, DataTypes } = require('sequelize');

const sequelize = new Sequelize('sc3mala4322_admin_flam_dev', 'sc3mala4322_admin_flam', '{*j;%K0=Z65(', {
  host: '109.234.165.210',
  dialect: 'mysql'
});

const db = {};

db.Sequelize = Sequelize;
db.sequelize = sequelize;

// Importer les modèles
db.Utilisateur = require('./models/utilisateur.model')(sequelize, DataTypes);
db.Role = require('./models/role.model')(sequelize, DataTypes);
db.Cours = require('./models/cours.model')(sequelize, DataTypes);
db.Dojo = require('./models/dojo.model')(sequelize, DataTypes);
db.CoursProf  = require('./models/CoursProf.model')(sequelize, DataTypes);
db.Adherent  = require('./models/adherent.model')(sequelize, DataTypes);
db.Appel  = require('./models/appel.model')(sequelize, DataTypes);
db.Parametre  = require('./models/parametre.model')(sequelize, DataTypes);
db.CoursAdherent  = require('./models/CoursAdherent.model')(sequelize, DataTypes);
db.UtilisateurDojo  = require('./models/UtilisateurDojo.model')(sequelize, DataTypes);
db.EmailAvertissement  = require('./models/EmailAvertissement.model')(sequelize, DataTypes);

// Associer les relations
Object.keys(db).forEach(model => {
  if (db[model].associate) db[model].associate(db);
});

module.exports = db;


