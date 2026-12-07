<?php
/**
 * Rebuild Info.C : réception d'une demande de réservation 48 h (V0, sans paiement).
 * Envoie un mail à la boutique, et un accusé de réception au client s'il a donné son e-mail.
 * Rien n'est enregistré sur le serveur.
 *
 * A RÉGLER une fois le domaine et la boîte mail créés chez Hostinger :
 */
const MAIL_BOUTIQUE = 'contact@rebuildinfo.com';   // boîte qui reçoit les réservations
const MAIL_EXPEDITEUR = 'contact@rebuildinfo.com'; // doit être une adresse du domaine hébergé chez Hostinger
const NOM_BOUTIQUE = 'Rebuild Info.C';
const TELEPHONE_BOUTIQUE = '[TÉLÉPHONE]';

header('X-Content-Type-Options: nosniff');
$veutJson = stripos($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json') !== false;

function repondre(bool $ok, string $message, int $code = 200): void
{
    global $veutJson;
    http_response_code($code);
    if ($veutJson) {
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => $ok, 'message' => $message], JSON_UNESCAPED_UNICODE);
    } else {
        header('Content-Type: text/html; charset=utf-8');
        $m = htmlspecialchars($message, ENT_QUOTES, 'UTF-8');
        echo "<!doctype html><html lang=\"fr\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width\">"
           . "<title>Réservation</title><link rel=\"stylesheet\" href=\"assets/css/style.css\">"
           . "<main class=\"conteneur page-texte\"><h1>Réservation</h1><p>$m</p><p><a href=\"./\">Retour au site</a></p></main></html>";
    }
    exit;
}

function propre(string $v, int $max): string
{
    $v = trim(str_replace(["\r", "\n", "\0"], ' ', $v));
    return function_exists('mb_substr') ? mb_substr($v, 0, $max) : substr($v, 0, $max);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    repondre(false, 'Méthode non autorisée.', 405);
}

// Piège à robots : ce champ est invisible pour un humain.
if (!empty($_POST['site_web'])) {
    repondre(true, 'Merci, votre demande a bien été envoyée.');
}

$ref = strtoupper(propre($_POST['ref'] ?? '', 20));
$nom = propre($_POST['nom'] ?? '', 80);
$tel = propre($_POST['telephone'] ?? '', 20);
$email = propre($_POST['email'] ?? '', 120);
$accord = !empty($_POST['accord']);

if ($nom === '' || strlen(preg_replace('/\D/', '', $tel)) < 9) {
    repondre(false, 'Merci d\'indiquer votre nom et un numéro de téléphone valide.', 422);
}
if (!$accord) {
    repondre(false, 'Merci de cocher la case d\'accord.', 422);
}
if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    repondre(false, 'L\'adresse e-mail ne semble pas valide.', 422);
}

// La pièce doit exister dans le stock publié et être disponible.
$stock = json_decode((string) @file_get_contents(__DIR__ . '/data/stock.json'), true);
$article = null;
foreach (($stock['articles'] ?? []) as $a) {
    if (strtoupper($a['ref'] ?? '') === $ref) { $article = $a; break; }
}
if (!$article) {
    repondre(false, 'Cette pièce n\'est plus en ligne. Appelez-nous au ' . TELEPHONE_BOUTIQUE . '.', 404);
}
if (($article['statut'] ?? '') !== 'disponible') {
    repondre(false, 'Cette pièce vient d\'être réservée par quelqu\'un d\'autre. Appelez-nous, on peut avoir l\'équivalent.', 409);
}

// Limite simple : 5 demandes par heure et par adresse IP.
$dossierLimite = sys_get_temp_dir() . '/rebuild_resa';
@mkdir($dossierLimite, 0700, true);
$fichierIp = $dossierLimite . '/' . hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . 'rebuild');
$horodatages = array_filter(
    array_map('intval', explode(',', (string) @file_get_contents($fichierIp))),
    fn($t) => $t > time() - 3600
);
if (count($horodatages) >= 5) {
    repondre(false, 'Trop de demandes d\'affilée. Appelez-nous au ' . TELEPHONE_BOUTIQUE . '.', 429);
}
$horodatages[] = time();
@file_put_contents($fichierIp, implode(',', $horodatages));

$prix = number_format((float) ($article['prix'] ?? 0), 0, ',', ' ') . ' €';
date_default_timezone_set('Europe/Paris');
$jusqua = date('d/m/Y à H\hi', time() + 48 * 3600);

$entetes = function (string $replyTo = ''): string {
    $h = [
        'From: ' . NOM_BOUTIQUE . ' <' . MAIL_EXPEDITEUR . '>',
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 8bit',
    ];
    if ($replyTo !== '') $h[] = 'Reply-To: ' . $replyTo;
    return implode("\r\n", $h);
};
$sujet = fn(string $s) => '=?UTF-8?B?' . base64_encode($s) . '?=';

$corpsBoutique = "Nouvelle demande de réservation 48 h\n\n"
    . "Pièce : {$article['nom']} ({$ref})\n"
    . "Prix affiché : $prix\n\n"
    . "Client : $nom\n"
    . "Téléphone : $tel\n"
    . 'E-mail : ' . ($email ?: 'non renseigné') . "\n\n"
    . "A faire :\n"
    . "1. Rappeler le client pour confirmer.\n"
    . "2. Passer la pièce en \"reserve\" dans data/stock.json (puis en \"vendu\" ou \"disponible\").\n"
    . "Réservation valable jusqu'au $jusqua.\n\n"
    . "Pensez à supprimer ce mail après 30 jours (engagement de la page Confidentialité).\n";

$envoye = @mail(MAIL_BOUTIQUE, $sujet("Réservation $ref : $nom"), $corpsBoutique, $entetes($email), '-f' . MAIL_EXPEDITEUR);

if (!$envoye) {
    repondre(false, 'L\'envoi n\'a pas fonctionné. Appelez-nous au ' . TELEPHONE_BOUTIQUE . ' ou passez en boutique.', 500);
}

if ($email !== '') {
    $corpsClient = "Bonjour $nom,\n\n"
        . "Nous avons bien reçu votre demande de réservation pour :\n"
        . "{$article['nom']} ($ref), $prix\n\n"
        . "Nous vous rappelons rapidement pour la confirmer. La pièce vous attend ensuite 48 h en boutique, "
        . "paiement sur place.\n\n"
        . NOM_BOUTIQUE . "\nGalerie Notre-Dame, 8 rue de Notre-Dame, 42600 Montbrison\n" . TELEPHONE_BOUTIQUE . "\n";
    @mail($email, $sujet("Votre réservation $ref chez " . NOM_BOUTIQUE), $corpsClient, $entetes(MAIL_BOUTIQUE), '-f' . MAIL_EXPEDITEUR);
}

repondre(true, 'C\'est noté ! On vous rappelle très vite pour confirmer. La pièce vous attendra 48 h en boutique.');
