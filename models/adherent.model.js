// models/adherent.model.js
module.exports = (sequelize, DataTypes) => {
  const Adherent = sequelize.define('Adherent', {
        id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
        },
        nom: {
        type: DataTypes.STRING,
        allowNull: false
        },
        prenom: {
        type: DataTypes.STRING,
        allowNull: false
        },
        email: {
        type: DataTypes.STRING,
        unique: true,
        allowNull: true
        },
        telephone: {
        type: DataTypes.STRING,
        unique: true,
        allowNull: true
        },
        date_inscription: {
        type: DataTypes.DATEONLY,
        unique: false,
        allowNull: true
        },
        dojoId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'dojoId'
        },
        categorie_age : {
        type: DataTypes.STRING,
        unique: false,
        allowNull: true
        },
        qrcode: {
          type: DataTypes.TEXT,
          allowNull: true
        },
    }, 
    {
        tableName: 'Adherent',
        timestamps: false,
        underscored: true,
        charset: 'latin1',
        collate: 'latin1_swedish_ci'
    }
);

  Adherent.associate = (models) => {
    Adherent.belongsTo(models.Dojo, { foreignKey: 'dojoId' });
    Adherent.hasMany(models.Appel, { foreignKey: 'adherentId' });
    Adherent.belongsToMany(models.Cours, {
      through: 'CoursAdherent',
      foreignKey: 'adherentId',
      otherKey: 'coursId',
    });
  };

  return Adherent;
};
