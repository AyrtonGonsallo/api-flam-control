module.exports = (sequelize, DataTypes) => {
  const UtilisateurDojo = sequelize.define('UtilisateurDojo', {
    dojoId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'Dojo',
        key: 'id'
      }
    },
    utilisateurId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'Utilisateur',
        key: 'id'
      }
    }
  }, {
    tableName: 'UtilisateurDojo',
    timestamps: false
  });

  return UtilisateurDojo;
};