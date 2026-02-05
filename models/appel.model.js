// models/adherent.model.js
module.exports = (sequelize, DataTypes) => {
  const Appel = sequelize.define('Appel', {
        id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
        },
        status: {
        type: DataTypes.BOOLEAN,// true present, false absent
        unique: false,
        allowNull: false
        },
        type: {
          type: DataTypes.ENUM('ponctuel', 'inscrit'),
          allowNull: false,
          defaultValue: 'inscrit',
        },
        date: {
        type: DataTypes.DATEONLY,
        unique: false,
        allowNull: false
        },
        semaine: {
        type: DataTypes.INTEGER,
        unique: false,
        allowNull: true
        },
        titre_semaine: {
        type: DataTypes.STRING,
        unique: false,
        allowNull: true
        },
        appel_deja_comptabilise: {
        type: DataTypes.BOOLEAN,// true present, false absent
        unique: false,
        allowNull: false
        },
      timestamp: {
        type: DataTypes.BIGINT,
        allowNull: true
      },
      saison: {
        type: DataTypes.STRING,
        allowNull: true
      },

        adherentId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'adherentId'
        },
        coursId : {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'coursId'
        },
    }, 
    {
        tableName: 'Appel',
        timestamps: false,
        underscored: true,
        charset: 'latin1',
        collate: 'latin1_swedish_ci',
        indexes: [
      {
        unique: true,
        fields: ['adherentId', 'coursId', 'date']  // empêche la duplication d’un appel par jour, cours et adhérent
      }
    ]
    }
);

  Appel.associate = (models) => {
    Appel.belongsTo(models.Adherent, { foreignKey: 'adherentId' });
    Appel.belongsTo(models.Cours, { foreignKey: 'coursId' });
  };

  return Appel;
};
