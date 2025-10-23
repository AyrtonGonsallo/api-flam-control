// cron_emails_absences.js
const path = require('path');
const ejs = require('ejs');
const nodemailer = require('nodemailer');
const db = require('../db');
const EmailAvertissement = db.EmailAvertissement;


function cleanCoursNom(coursNom) {
  return coursNom.replace(/(\d{2}:\d{2}):\d{2}$/, '$1');
}

// Fonction pour formater la date en français
function formatDateFR(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(date);
}

(async () => {
  try {
    console.log(`[${new Date().toISOString()}] Lancement du script envoi d'emails d'avertissement...`);

    // 1️⃣ Récupérer les avertissements à envoyer
    const avertissements = await EmailAvertissement.findAll({
  where: { status: 0 },
  limit: 3
});

    if (!avertissements.length) {
      console.log('Aucun email à envoyer.');
      process.exit(0);
    }

    // 2️⃣ Configurer Nodemailer (exemple SMTP)
    const transporter = nodemailer.createTransport({
      host: 'Flam Maroc.nash-project.name', // Serveur SMTP de admin@Flam Maroc.nash-project.name
      port: 465, // Port SMTP
      secure: true, // Utiliser SSL
      auth: {
        user: 'admin@Flam Maroc.nash-project.name', // Votre adresse e-mail
        pass: '[wRe])c9Z,~-' // Votre mot de passe
      }
    });

    // 3️⃣ Charger le template EJS
    const templatePath = path.join(__dirname, '..','mails-templates', 'avertissement_absence.ejs');

    for (const avert of avertissements) {

      // Rendu EJS → HTML
      const htmlContent = await ejs.renderFile(templatePath, {
        adherentNom: avert.adherentNom,
        coursNom: cleanCoursNom(avert.coursNom),
        dateDebut: formatDateFR(avert.datedebut),
        dateFin: formatDateFR(avert.dateFin),
        totalAbsences: avert.totalAbscences
      });

      // 4️⃣ Envoi email
      try {
        await transporter.sendMail({
          from:  '"OJ Nice" <admin@Flam Maroc.nash-project.name>',
          //to: adherent.avert || "ayrtongonsallo444@gmail.com", // à ajuster
          to: "ayrtongonsallo444@gmail.com",
          subject: `Avertissement : ${avert.totalAbscences} absences consécutives`,
          html: htmlContent
        });

        // 5️⃣ Mise à jour du statut
        await avert.update({ status: 1, dateEnvoi: Date(), objet:`Avertissement : ${avert.totalAbscences} absences consécutives`, contenu:htmlContent,});

        console.log(`✅ Email envoyé à ${avert.adherentNom}`);
      } catch (err) {
        console.error(`❌ Erreur envoi email à ${avert.adherentNom}:`, err.message);
      }
    }

    console.log(`📨 ${avertissements.length} email(s) traités.`);
    process.exit(0);

  } catch (error) {
    console.error('❌ Erreur dans le cron emails absences :', error);
    process.exit(1);
  }
})();
