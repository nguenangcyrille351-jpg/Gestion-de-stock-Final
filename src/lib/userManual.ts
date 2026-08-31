import { jsPDF } from 'jspdf';

interface ManualOptions {
  companyName?: string;
}

const BLUE: [number, number, number] = [37, 99, 235];
const DARK: [number, number, number] = [30, 41, 59];
const MUTED: [number, number, number] = [71, 85, 105];

export function downloadUserManual({ companyName = 'StockPro' }: ManualOptions = {}): void {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;
  let y = 20;

  const addFooter = () => {
    pdf.setFontSize(8);
    pdf.setTextColor(...MUTED);
    pdf.text(companyName, margin, pageHeight - 10);
    pdf.text(`Page ${pdf.getNumberOfPages()}`, pageWidth - margin, pageHeight - 10, { align: 'right' });
  };

  const newPageIfNeeded = (height: number) => {
    if (y + height > pageHeight - 20) {
      addFooter();
      pdf.addPage();
      y = 20;
    }
  };

  const paragraph = (text: string, size = 10, color: [number, number, number] = MUTED, spacing = 5) => {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
    const lines = pdf.splitTextToSize(text, contentWidth) as string[];
    newPageIfNeeded(lines.length * 4.5 + spacing);
    pdf.text(lines, margin, y);
    y += lines.length * 4.5 + spacing;
  };

  const heading = (text: string, level: 1 | 2 = 1) => {
    const height = level === 1 ? 14 : 10;
    newPageIfNeeded(height);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(level === 1 ? 16 : 12);
    pdf.setTextColor(...(level === 1 ? BLUE : DARK));
    pdf.text(text, margin, y);
    y += height;
  };

  const bullet = (text: string) => {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.setTextColor(...MUTED);
    const lines = pdf.splitTextToSize(text, contentWidth - 7) as string[];
    newPageIfNeeded(lines.length * 4.5 + 2);
    pdf.setTextColor(...BLUE);
    pdf.text('•', margin, y);
    pdf.setTextColor(...MUTED);
    pdf.text(lines, margin + 5, y);
    y += lines.length * 4.5 + 2;
  };

  const section = (title: string, intro: string, items: string[]) => {
    heading(title);
    paragraph(intro);
    items.forEach(bullet);
    y += 3;
  };

  pdf.setFillColor(...BLUE);
  pdf.rect(0, 0, pageWidth, 58, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(28);
  pdf.text(companyName, margin, 27);
  pdf.setFontSize(17);
  pdf.text("Manuel d'utilisation", margin, 39);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.text('Gestion de stock, ventes, clients et réparations', margin, 49);
  y = 76;

  heading('Bienvenue', 1);
  paragraph(`Ce manuel explique comment utiliser ${companyName} au quotidien. L'application permet de gérer les produits, les achats, le stock, les ventes, les factures, les clients, les réparations et les rapports depuis un seul espace.`);
  paragraph(`Pour commencer, connectez-vous avec votre adresse e-mail et votre mot de passe, puis utilisez le menu à gauche pour ouvrir la fonction souhaitée. Les écrans accessibles dépendent de votre rôle.`);

  section('1. Tableau de bord', 'Le tableau de bord donne une vue rapide de l’activité de l’entreprise.', [
    'Consultez le chiffre d’affaires, le nombre de ventes, la valeur du stock et les réparations.',
    'Repérez les produits en stock faible ou épuisés grâce aux alertes.',
    'Utilisez les raccourcis pour accéder rapidement aux ventes, produits et clients.',
  ]);

  section('2. Produits, catégories et marques', 'Le menu Produits contient le catalogue des articles vendus.', [
    'Ajoutez un produit avec sa référence, son nom, sa catégorie, sa marque, son prix d’achat, son prix de vente et sa quantité.',
    'Utilisez la recherche pour retrouver rapidement un produit par nom, référence ou code-barres.',
    'Modifiez les informations avec le bouton de modification et supprimez un produit uniquement s’il n’est plus nécessaire.',
    'Créez d’abord les catégories et les marques dans leurs écrans dédiés afin de garder un catalogue organisé.',
  ]);

  section('3. Fournisseurs et achats', 'Les fournisseurs et les achats servent à suivre les entrées de marchandises.', [
    'Enregistrez les coordonnées du fournisseur : nom, contact, téléphone, e-mail et adresse.',
    'Créez un achat en sélectionnant un fournisseur et les produits reçus.',
    'Ajoutez les quantités et les prix d’achat, puis enregistrez l’achat.',
    'Lorsqu’un achat est marqué comme reçu, les quantités disponibles sont mises à jour dans le stock.',
  ]);

  section('4. Gestion du stock', 'L’écran Stock permet de surveiller les mouvements et les niveaux disponibles.', [
    'Consultez les quantités disponibles, les seuils minimum et la valeur du stock.',
    'Utilisez les alertes pour identifier les produits à réapprovisionner.',
    'Les entrées liées aux achats reçus et les sorties liées aux ventes sont suivies automatiquement.',
  ]);

  section('5. Créer une vente et une facture', 'L’écran Ventes permet de créer une vente complète et sa facture.', [
    'Cliquez sur Nouvelle vente, choisissez un client ou laissez la vente sans client.',
    'Ajoutez un ou plusieurs produits, indiquez les quantités et vérifiez le sous-total.',
    'Appliquez une remise si nécessaire, vérifiez la TVA et sélectionnez le mode de paiement.',
    'Vous pouvez faire signer le client et le vendeur directement dans les zones de signature.',
    'Enregistrez la vente pour diminuer automatiquement le stock et générer le numéro de facture.',
    'Ouvrez une vente pour consulter les détails, puis cliquez sur Imprimer ou Télécharger PDF.',
    'Le bouton Imprimer ouvre la fenêtre d’impression. Choisissez votre imprimante ou l’option Enregistrer au format PDF.',
  ]);

  section('6. Clients', 'L’écran Clients centralise les informations et l’historique des acheteurs.', [
    'Ajoutez le nom, le téléphone, l’e-mail, le quartier ou la localisation et l’adresse du client.',
    'Recherchez un client et ouvrez sa fiche pour voir ses coordonnées et son total dépensé.',
    'Les informations du client sélectionné apparaissent sur la facture.',
  ]);

  section('7. Réparations', 'L’écran Dépannage permet de suivre un appareil depuis sa réception jusqu’à sa livraison.', [
    'Enregistrez le client, l’appareil, la marque, le modèle, le numéro de série et le problème signalé.',
    'Ajoutez le diagnostic, les pièces remplacées, le technicien et le coût.',
    'Faites évoluer le statut : Reçu, Diagnostic, Réparation, Terminé ou Livré.',
    'Utilisez l’historique pour retrouver les interventions précédentes.',
  ]);

  section('8. Rapports', 'Les rapports permettent d’analyser l’activité sur une période choisie.', [
    'Sélectionnez une période avec les dates de début et de fin, ou utilisez une période proposée.',
    'Consultez le chiffre d’affaires, les bénéfices, les ventes, les réparations et la valeur du stock.',
    'Visualisez tous les produits vendus pendant la période, avec les quantités et le chiffre d’affaires.',
    'Recherchez un produit par nom ou référence et triez la liste par produit, quantité ou chiffre d’affaires.',
    'Les ventes annulées ne sont pas prises en compte dans les produits vendus ni dans les indicateurs.',
    'Utilisez l’export ou l’impression du rapport si vous devez le partager.',
  ]);

  section('9. Notifications', 'Les notifications attirent l’attention sur les événements importants.', [
    'Consultez les alertes de stock faible ou épuisé et les événements liés aux ventes ou réparations.',
    'Ouvrez une notification pour accéder à l’écran concerné.',
    'Marquez les notifications comme lues après les avoir traitées.',
  ]);

  section('10. Paramètres et utilisateurs', 'Les paramètres sont réservés à l’administrateur.', [
    'Renseignez le nom, l’adresse, le téléphone, l’e-mail et le numéro fiscal de l’entreprise.',
    'Ces informations apparaissent sur les factures et les rapports.',
    'Définissez la devise et le taux de TVA appliqués par défaut aux nouvelles ventes.',
    'Ajoutez des utilisateurs, attribuez un rôle et activez ou désactivez leur accès.',
    'Utilisez les autorisations pour choisir les écrans accessibles à chaque rôle.',
  ]);

  section('11. Rôles et bonnes pratiques', 'Chaque utilisateur doit utiliser son propre compte.', [
    'Administrateur : accès complet, gestion des utilisateurs et des autorisations.',
    'Secrétaire : ventes, produits, clients, réparations et notifications selon les autorisations définies.',
    'Magasinier : produits, stock et notifications selon les autorisations définies.',
    'Vérifiez les quantités et les prix avant d’enregistrer une vente.',
    'Enregistrez les achats dès leur réception pour garder le stock à jour.',
    'Renseignez les coordonnées client afin de retrouver facilement les factures.',
  ]);

  heading('Assistance rapide', 1);
  paragraph('Si une information semble incorrecte, vérifiez d’abord la période du rapport, le statut de la vente, les quantités saisies et les paramètres de l’entreprise. En cas de problème d’accès, contactez l’administrateur de votre entreprise.');

  addFooter();
  pdf.save(`Manuel_utilisation_${companyName.replace(/[^a-z0-9]+/gi, '_')}.pdf`);
}
