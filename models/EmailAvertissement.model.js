// models/adherent.model.js
module.exports = (sequelize, DataTypes) => {
  const EmailAvertissement = sequelize.define('EmailAvertissement', {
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
        date: {
        type: DataTypes.DATEONLY,
        unique: false,
        allowNull: false
        },
        adherentId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'adherentId'
        },
        adherentNom: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'adherentNom'
        },
        adherentEmail: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'adherentEmail'
        },
        coursId : {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'coursId'
        },
        coursNom : {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'coursNom'
        },
        totalAbscences : {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'totalAbscences'
        },
        datedebut: {
        type: DataTypes.DATEONLY,
        unique: false,
        allowNull: true,
        field: 'datedebut'
        },
        dateFin: {
        type: DataTypes.DATEONLY,
        unique: false,
        allowNull: true,
        field: 'dateFin'
        },
         dateEnvoi: {
        type: DataTypes.DATE,
        unique: false,
        allowNull: true,
        field: 'dateEnvoi'
        },
         objet: {
        type: DataTypes.STRING,
        unique: false,
        allowNull: true,
        field: 'objet'
        },
        contenu: {
        type: DataTypes.TEXT,
        unique: false,
        allowNull: true,
        field: 'contenu'
        },
    }, 
    {
        tableName: 'EmailAvertissement',
        timestamps: false,
        underscored: true,
        charset: 'latin1',
        collate: 'latin1_swedish_ci',
      
    }
);



  return EmailAvertissement;
};
