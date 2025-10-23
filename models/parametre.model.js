// models/parametre.model.js
module.exports = (sequelize, DataTypes) => {
  const Parametre = sequelize.define('Parametre', {
        id: {
          type: DataTypes.INTEGER,
          primaryKey: true,
          autoIncrement: true,
          allowNull: false
        },
        nom: {
          type: DataTypes.STRING(255),
          allowNull: false,
        field: 'nom'
        },
        valeur: {
          type: DataTypes.STRING(255),
          allowNull: true,
        field: 'valeur'
        },
        DateCreation: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: DataTypes.NOW,
        field: 'DateCreation'
        },
        DateModification: {
          type: DataTypes.DATE,
          allowNull: true,
        field: 'DateModification'
        }
    }, 
    {
        tableName: 'Parametre',
        timestamps: false,
        underscored: true,
        charset: 'latin1',
        collate: 'latin1_swedish_ci'
    }
);



  return Parametre;
};
