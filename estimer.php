<?php
/**
 * Rebuild Info.C : demande d'estimation précise de reprise.
 * Envoie un mail à la boutique (avec la photo en pièce jointe si fournie),
 * et un accusé de réception au client s'il a donné son e-mail.
 * Rien n'est enregistré sur le serveur : la photo est seulement jointe au mail.
 */
const MAIL_BOUTIQUE = 'contact@rebuildinfo.com';
const MAIL_EXPEDITEUR = 'contact@rebuildinfo.com';
const NOM_BOUTIQUE = 'Rebuild Info.C';
const TELEPHONE_BOUTIQUE = '[TÉLÉPHONE]';
const PHOTO_MAX = 8 * 1024 * 1024;
const ETATS = [
    'comme_neuf' => 'Comme neuf',
    'bon_etat' => 'Bon état',
    'use' => 'Usé',
    'panne' => 'En panne ou pour pièces',
];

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
           . "<title>Estimation</title><link rel=\"stylesheet\" href=\"assets/css/style.css\">"
           . "<main class=\"conteneur page-texte\"><h1>Estimation de reprise</h1><p>$m</p><p><a href=\"./#rachat\">Retour au site</a></p></main></html>";
    }
    exit;
}

/** Une ligne : sans retour à la ligne (pas d'injection d'en-têtes), tronquée. */
function propre(string $v, int $max): string
{
    $v = trim(str_replace(["\r", "\n", "\0"], ' ', $v));
    return function_exists('mb_substr') ? mb_substr($v, 0, $max) : substr($v, 0, $max);
}

/** Texte libre : retours à la ligne gardés, caractères de contrôle retirés. */
function texteLibre(string $v, int $max): string
{
    $v = preg_replace('/[^\P{C}\n]/u', '', str_replace("\r\n", "\n", $v)) ?? '';
    $v = trim($v);
    return function_exists('mb_substr') ? mb_substr($v, 0, $max) : substr($v, 0, $max);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    repondre(false, 'Méthode non autorisée.', 405);
}
if (!empty($_POST['site_web'])) {
    repondre(true, 'Merci, votre demande a bien été envoyée.');
}

$categorie = propre($_POST['categorie'] ?? '', 60);
$modele = propre($_POST['modele'] ?? '', 120);
$etat = $_POST['etat'] ?? '';
$etatTxt = ETATS[$etat] ?? 'Non précisé';
$fourchette = propre($_POST['fourchette'] ?? '', 60);
$description = texteLibre($_POST['description'] ?? '', 1000);
$nom = propre($_POST['nom'] ?? '', 80);
$tel = propre($_POST['telephone'] ?? '', 20);
$email = propre($_POST['email'] ?? '', 120);
$accord = !empty($_POST['accord']);

if ($categorie === '' || $modele === '') {
    repondre(false, 'Indiquez le type de matériel et son modèle.', 422);
}
if ($nom === '' || strlen(preg_replace('/\D/', '', $tel)) < 9) {
    repondre(false, 'Merci d\'indiquer votre nom et un numéro de téléphone valide.', 422);
}
if (!$accord) {
    repondre(false, 'Merci de cocher la case d\'accord.', 422);
}
if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    repondre(false, 'L\'adresse e-mail ne semble pas valide.', 422);
}

// Photo facultative : vérifiée sur son contenu réel, jamais sur le nom ou le type annoncé.
$photo = null;
$f = $_FILES['photo'] ?? null;
if ($f && ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
    if ($f['error'] === UPLOAD_ERR_INI_SIZE || $f['error'] === UPLOAD_ERR_FORM_SIZE || $f['size'] > PHOTO_MAX) {
        repondre(false, 'La photo dépasse 8 Mo. Choisissez-en une plus légère.', 413);
    }
    if ($f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) {
        repondre(false, 'La photo n\'a pas pu être reçue. Réessayez, ou envoyez la demande sans photo.', 400);
    }
    $types = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/heic' => 'heic', 'image/heif' => 'heif'];
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
    if (!isset($types[$mime])) {
        repondre(false, 'Format de photo non reconnu (JPEG, PNG, WebP ou HEIC).', 415);
    }
    $photo = ['mime' => $mime, 'nom' => 'photo.' . $types[$mime], 'contenu' => file_get_contents($f['tmp_name'])];
}

// Limite simple : 5 demandes par heure et par adresse IP (même mécanisme que la réservation).
$dossierLimite = sys_get_temp_dir() . '/rebuild_estim';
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

$sujet = fn(string $s) => '=?UTF-8?B?' . base64_encode($s) . '?=';

$corps = "Nouvelle demande d'estimation de reprise\n\n"
    . "Matériel : $categorie\n"
    . "Modèle : $modele\n"
    . "État indiqué : $etatTxt\n"
    . 'Fourchette affichée sur le site : ' . ($fourchette ?: 'aucune') . "\n\n"
    . "Précisions :\n" . ($description ?: '(aucune)') . "\n\n"
    . "Client : $nom\n"
    . "Téléphone : $tel\n"
    . 'E-mail : ' . ($email ?: 'non renseigné') . "\n"
    . 'Photo : ' . ($photo ? 'en pièce jointe' : 'aucune') . "\n\n"
    . "Pensez à supprimer ce mail après 30 jours (engagement de la page Confidentialité).\n";

$entetes = [
    'From: ' . NOM_BOUTIQUE . ' <' . MAIL_EXPEDITEUR . '>',
    'MIME-Version: 1.0',
];
if ($email !== '') {
    $entetes[] = 'Reply-To: ' . $email;
}
if ($photo) {
    $frontiere = 'rb_' . bin2hex(random_bytes(12));
    $entetes[] = "Content-Type: multipart/mixed; boundary=\"$frontiere\"";
    $message = "--$frontiere\r\n"
        . "Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
        . chunk_split(base64_encode($corps)) . "\r\n"
        . "--$frontiere\r\n"
        . "Content-Type: {$photo['mime']}; name=\"{$photo['nom']}\"\r\n"
        . "Content-Transfer-Encoding: base64\r\n"
        . "Content-Disposition: attachment; filename=\"{$photo['nom']}\"\r\n\r\n"
        . chunk_split(base64_encode($photo['contenu'])) . "\r\n"
        . "--$frontiere--\r\n";
} else {
    $entetes[] = 'Content-Type: text/plain; charset=UTF-8';
    $entetes[] = 'Content-Transfer-Encoding: 8bit';
    $message = $corps;
}

$envoye = @mail(MAIL_BOUTIQUE, $sujet("Estimation : $modele ($nom)"), $message, implode("\r\n", $entetes), '-f' . MAIL_EXPEDITEUR);
if (!$envoye) {
    repondre(false, 'L\'envoi n\'a pas fonctionné. Appelez-nous au ' . TELEPHONE_BOUTIQUE . ' ou passez en boutique.', 500);
}

if ($email !== '') {
    $corpsClient = "Bonjour $nom,\n\n"
        . "Nous avons bien reçu votre demande d'estimation pour : $modele ($categorie).\n"
        . "Nous la regardons et revenons vers vous rapidement, en général sous 24 h ouvrées.\n\n"
        . "Le prix définitif est fixé après un test en boutique, devant vous. "
        . "Pensez à votre pièce d'identité, obligatoire pour tout rachat.\n\n"
        . NOM_BOUTIQUE . "\nGalerie Notre-Dame, 8 rue de Notre-Dame, 42600 Montbrison\n" . TELEPHONE_BOUTIQUE . "\n";
    @mail($email, $sujet("Votre demande d'estimation chez " . NOM_BOUTIQUE), $corpsClient,
        implode("\r\n", ['From: ' . NOM_BOUTIQUE . ' <' . MAIL_EXPEDITEUR . '>', 'Reply-To: ' . MAIL_BOUTIQUE,
            'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: 8bit']),
        '-f' . MAIL_EXPEDITEUR);
}

repondre(true, 'C\'est envoyé ! On regarde votre matériel et on vous répond très vite.');
