<?php
require __DIR__ . '/_assert.php';
require __DIR__ . '/../../includes/startlist_parse.php';

$event = ['name' => '50m dowolny', 'nr' => 1];
$heat  = ['nr' => 4, 'total' => 15, 'godz' => '9:00'];

// "NAZWISKO Imię" (Splash, most lists)
$e = sl_parse_entry_line('    4 Gancarz Iga                  15     Jedynka Solex Lębork                                 NT', $event, $heat, 'Solex Lębork');
check('plain name', $e['imie'] ?? null, 'Gancarz Iga');
check('NT → no time', array_key_exists('czas', $e ?? []), false);

// "NAZWISKO, Imię" (e.g. ZSOMS Kraków 2026) — the comma used to reject every line
$line = '    3 JUREK, Hanna                                 13      Stowarzyszenie Olimpijczyk Proszówki                   33.32';
$e = sl_parse_entry_line($line, $event, $heat, 'Olimpijczyk Proszówki');
check('comma name parsed', $e['imie'] ?? null, 'Jurek Hanna');
check('comma name lane', $e['tor'] ?? null, 3);
check('comma name time', $e['czas'] ?? null, sl_normalize_time('33.32'));
check('other club filtered out', sl_parse_entry_line($line, $event, $heat, 'Jordan Kraków'), null);

check('apostrophe name', sl_parse_entry_line("    2 O'NEIL, Mia                                  12      UKS Delfin                                             NT", $event, $heat, 'Delfin')['imie'] ?? null, "O'neil Mia");

// Lanes: 10-lane pools number them 0–9 (Lublin, ZMP 13 lat 2026), others 1–10 — lane 0 used to be dropped
$club = 'St. Olimpijczyk Proszówki';
$lane0 = '   0 JUREK Hanna                        13   St. Olimpijczyk Proszówki                         2:36.44';
$e = sl_parse_entry_line($lane0, $event, $heat, $club);
check('lane 0 parsed', $e['imie'] ?? null, 'Jurek Hanna');
check('lane 0 kept as 0', $e['tor'] ?? null, 0);
check('lane 0 time', $e['czas'] ?? null, sl_normalize_time('2:36.44'));
$lane10 = '  10 JUREK Hanna                        13   St. Olimpijczyk Proszówki                         2:36.44';
check('lane 10 parsed', sl_parse_entry_line($lane10, $event, $heat, $club)['tor'] ?? null, 10);
$lane11 = '  11 JUREK Hanna                        13   St. Olimpijczyk Proszówki                         2:36.44';
check('lane 11 rejected', sl_parse_entry_line($lane11, $event, $heat, $club), null);

$starts = fn(array $z) => array_merge(...array_map(fn($b) => $b['starty'], $z['bloki']));

// Whole heat in the -layout format: a lane-0 start is imported like any other
$layout = "Konkurencja 9                          Dziewcząt, 200m grzbietowy                                13 lat\n"
        . "Seria 7 z 7, 11:23\n"
        . "   0 JUREK Hanna                        13   St. Olimpijczyk Proszówki                         2:36.44\n"
        . "   1 STĘPIEŃ Eliza                      13   UKP Gryf Dębica                                   2:34.77\n"
        . "   9 WOLNIK Aleksandra                  13   St. Olimpijczyk Proszówki                         2:36.83\n";
$s = $starts(parse_startlist_text($layout, $club, '25m'));
check('layout: lane 0 and 9 imported', array_map(fn($x) => [$x['imie'], $x['tor']], $s),
      [['Jurek Hanna', 0], ['Wolnik Aleksandra', 9]]);

// Same heat as the PHP fallback extractor gives it (one field per line)
$vertical = "Konkurencja 9, Dziewcząt, 200m grzbietowy\n"
          . "Seria 7 z 7, 11:23\n"
          . "0\nJUREK Hanna\n13\nSt. Olimpijczyk Proszówki\n2:36.44\n"
          . "1\nSTĘPIEŃ Eliza\n13\nUKP Gryf Dębica\n2:34.77\n"
          . "9\nWOLNIK Aleksandra\n13\nSt. Olimpijczyk Proszówki\n2:36.83\n";
$s = $starts(parse_startlist_text_vertical($vertical, $club, '25m'));
check('vertical: lane 0 and 9 imported', array_map(fn($x) => [$x['imie'], $x['tor']], $s),
      [['Jurek Hanna', 0], ['Wolnik Aleksandra', 9]]);

// sl_club_matches
check('full name', sl_club_matches('Stowarzyszenie Olimpijczyk Proszówki', 'Stowarzyszenie Olimpijczyk Proszówki'), true);
check('without legal form', sl_club_matches('Olimpijczyk Proszówki', 'Stowarzyszenie Olimpijczyk Proszówki'), true);
check('no diacritics, lowercase', sl_club_matches('olimpijczyk proszowki', 'Stowarzyszenie Olimpijczyk Proszówki'), true);
check('other city not matched', sl_club_matches('Stowarzyszenie Olimpijczyk Proszówki', 'Stowarzyszenie "OLIMPIJCZYK KRAKÓW"'), false);
check('two words', sl_club_matches('BOSiR Brzesko', 'BOSiR Brzesko'), true);
check('one word', sl_club_matches('Brzesko', 'BOSiR Brzesko'), true);
check('extra legal form in filter', sl_club_matches('UKS Solex Lębork', 'Jedynka Solex Lębork'), true);
check('quoted club name', sl_club_matches('Feniks Dębica', 'UKS "Feniks" Dębica'), true);
check('only generic words', sl_club_matches('UKS', 'UKS "Feniks" Dębica'), true);
check('different club', sl_club_matches('Jordan Kraków', 'KS Korona 1919 Kraków'), false);

finish();
