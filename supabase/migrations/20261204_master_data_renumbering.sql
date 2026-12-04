-- =====================================================================
-- Master data : renumérotation des matériaux et des business partners,
-- BOM par plant, production versions, info records TV stand.
--
-- Idempotent : on peut relancer le script sans créer de doublon.
--   1. les lignes qui portent encore un ancien numéro prennent le nouveau
--      (même ligne : step_id et historique conservés) ;
--   2. les lignes existantes (même type + même clé) reçoivent les valeurs
--      ci-dessous, seulement si quelque chose change ;
--   3. les lignes absentes sont créées.
-- Colonne NULL dans la source = valeur existante conservée.
-- Aucune ligne n'est supprimée ; aucune autre table n'est modifiée.
-- =====================================================================

drop table if exists _md_src;
create temp table _md_src (
  type     text not null,
  cle      text not null,
  old_keys text[] not null default '{}',
  nom      text not null,
  lien     text,          -- NULL : on garde le lien existant
  tcode    text not null,
  resp     text,          -- NULL : on garde le responsable existant
  remarque text not null
);

insert into _md_src (type, cle, old_keys, nom, lien, tcode, resp, remarque) values
-- 1. Matériaux
('Material', '120001', '{T2-120001}', 'LED light',       null, 'MM01', null, 'ROH'),
('Material', '120002', '{T2-120002}', 'Power unit',      null, 'MM01', null, 'ROH'),
('Material', '120003', '{T2-120003}', 'TV remote',       null, 'MM01', null, 'ROH'),
('Material', '120004', '{T2-120004}', 'TV stand',        null, 'MM01', null, 'ROH'),
('Material', '120005', '{T2-120005}', 'Soundbar casing', null, 'MM01', null, 'ROH'),
('Material', '120006', '{T2-120006}', 'OLED polymer',    null, 'MM01', null, 'ROH'),
('Material', '220001', '{T2-220001}', 'LED screen',      null, 'MM01', null, 'HALB'),
('Material', '220002', '{T2-220002}', 'OLED screen',     null, 'MM01', null, 'HALB'),
('Material', '220003', '{T2-220003}', 'Polymer plate',   null, 'MM01', null, 'HALB'),
('Material', '220004', '{T2-220004}', 'Speaker',         null, 'MM01', null, 'HALB'),
('Material', '320001', '{T2-320001}', 'LED TV',          null, 'MM01', null, 'FERT'),
('Material', '320002', '{T2-320002}', 'OLED TV',         null, 'MM01', null, 'FERT'),
('Material', '320003', '{T2-320003}', 'Soundbar',        null, 'MM01', null, 'FERT'),
('Material', '420001', '{T2-420001}', 'Folded box',      null, 'MM01', null, 'VERP (was ROH)'),
('Material', '420002', '{T2-420002}', 'Printed box',     null, 'MM01', null, 'VERP (was ROH)'),
('Material', '420003', '{}',          'Folded box (BOM component)', null, 'MM01', null,
 'VERP · used as component in the printed box BOMs'),
('Autre', '', '{}', 'Toilet paper, pallet', null, '', null,
 'No material master (text item), account assignment K'),

-- 2. Business partners (102002, 102901 et 220902 ne sont pas renommés : ils sont archivés plus bas)
('Business partner fournisseur', '102001', '{T2V001}', 'T2 Components Supplier NL',        null, 'BP', 'Mazen',  'Vendor · Z2SU'),
('Business partner fournisseur', '102003', '{T2V002}', 'Box printer',                      null, 'BP', 'Moad',   'Vendor · Z2SU · Organization (replaces 102002)'),
('Business partner fournisseur', '102005', '{}',       'TV standaard (TV stand supplier)', null, 'BP', '',       'Vendor · Z2SU'),
('Business partner fournisseur', '112901', '{T2V9AN}', 'T2 Philo Antwerp (IC)',            null, 'BP', 'Mazen',  'IC vendor · plant P2AN'),
('Business partner fournisseur', '102903', '{T2V9BD}', 'T2 Philo Breda (IC)',              null, 'BP', 'Moad',   'IC vendor · C2BE · P2BX, P2AN · plant P2BR (replaces 102901)'),
('Business partner fournisseur', '102902', '{T2V9DE}', 'T2 Philo Delft (IC)',              null, 'BP', 'Armel',  'IC vendor'),
('Business partner fournisseur', '112902', '{T2V9BX}', 'T2 Philo Brussels (IC)',           null, 'BP', 'Thomas', 'IC vendor'),
('Business partner client',      '220001', '{T2C001}', 'T2 Retail Customer NL',            null, 'BP', 'Mazen',  'Customer · Z2CU'),
('Business partner client',      '220002', '{T2C002}', 'Customer BE',                      null, 'BP', 'Thomas', 'Customer · Z2CU'),
('Business partner client',      '220003', '{T2C003}', 'Hotel NL',                         null, 'BP', 'Armel',  'Customer · Z2CU'),
('Business partner client',      '220904', '{T2C9AN}', 'T2 Philo Antwerp (IC)',            null, 'BP', 'Mazen',  'IC customer · S2NL/29'),
('Business partner client',      '220905', '{T2C9DE}', 'T2 Philo Delft (IC)',              null, 'BP', 'Moad',   'IC customer · C2BE · S2BE/29 · deliv. plant P2AN (replaces 220902)'),
('Business partner client',      '220901', '{T2C9BR}', 'T2 Philo Breda (IC)',              null, 'BP', 'Armel',  'IC customer'),
('Business partner client',      '220903', '{T2C9BX}', 'T2 Philo Brussels (IC)',           null, 'BP', 'Thomas', 'IC customer'),

-- 3. BOM (une ligne par plant ; l'ancienne ligne « P2BR · P2BX » devient celle de P2BR)
('BOM', '420002-P2BR', '{T2-420002 / P2BR}',        'Printed box',   'P2BR', 'CS01', 'Moad',   'usage 1 · valid from 01.11.2026 · 1 × 420003 folded box'),
('BOM', '420002-P2BX', '{}',                        'Printed box',   'P2BX', 'CS01', 'Moad',   'usage 1 · valid from 01.11.2026 · 1 × 420003 folded box'),
('BOM', '420002-P2AN', '{}',                        'Printed box',   'P2AN', 'CS01', 'Armel',  'usage 1 · valid from 01.11.2026 · 1 × 420003 folded box'),
('BOM', '220003-P2DE', '{T2-220003 / P2DE}',        'Polymer plate', 'P2DE', 'CS01', 'Armel',  'usage 1 · valid from 01.11.2026 · 1 KG × 120006 OLED polymer'),
('BOM', '220001-P2BR', '{T2-220001 / P2BR · P2BX}', 'LED screen',    'P2BR', 'CS01', 'Thomas', 'usage 1 · valid from 01.11.2026 · 2,500 × 120001 LED light · 1 × 120002 power unit'),
('BOM', '220001-P2BX', '{}',                        'LED screen',    'P2BX', 'CS01', 'Thomas', 'usage 1 · valid from 01.11.2026 · 2,500 × 120001 LED light · 1 × 120002 power unit'),

-- 4. Production versions (une par BOM ; responsable des nouvelles = celui de la BOM)
('Production version', '420002-P2BR-0001', '{0001 · T2-420002 / P2BR}', 'T2 Printed box PV1',   null,   'C223', null,    '0001 · valid 01.11.2026–31.12.9999 · lot 1–99,999,999 · alt. BOM 1 · usage 1'),
('Production version', '420002-P2BX-0001', '{}',                        'T2 Printed box PV1',   'P2BX', 'C223', 'Moad',  '0001 · valid 01.11.2026–31.12.9999 · lot 1–99,999,999 · alt. BOM 1 · usage 1'),
('Production version', '420002-P2AN-0001', '{}',                        'T2 Printed box PV1',   'P2AN', 'C223', 'Armel', '0001 · valid 01.11.2026–31.12.9999 · lot 1–99,999,999 · alt. BOM 1 · usage 1'),
('Production version', '220003-P2DE-0001', '{0001 · T2-220003 / P2DE}', 'T2 Polymer plate PV1', null,   'C223', null,    '0001 · valid 01.11.2026–31.12.9999 · lot 1–99,999,999 · alt. BOM 1 · usage 1'),
('Production version', '220001-P2BR-0001', '{0001 · T2-220001 / P2BR}', 'T2 LED screen PV1',    null,   'C223', null,    '0001 · valid 01.11.2026–31.12.9999 · lot 1–99,999,999 · alt. BOM 1 · usage 1'),
('Production version', '220001-P2BX-0001', '{0001 · T2-220001 / P2BX}', 'T2 LED screen PV1',    null,   'C223', null,    '0001 · valid 01.11.2026–31.12.9999 · lot 1–99,999,999 · alt. BOM 1 · usage 1'),

-- 5. Info records (numéros SAP à ajouter plus tard à la main)
('Info record', 'IR-102005-120004-P2BR', '{}', 'TV stand – TV standaard', 'P2BR / 2BR', 'ME11', 'Moad', '€20 per 1 PC · tax 1L · planned delivery 5 days · standard'),
('Info record', 'IR-102005-120004-P2BX', '{}', 'TV stand – TV standaard', 'P2BX / 2BX', 'ME11', 'Moad', '€20 per 1 PC · tax 0I · planned delivery 5 days · standard'),
('Info record', 'IR-102005-120004-P2AN', '{}', 'TV stand – TV standaard', 'P2AN / 2AN', 'ME11', 'Moad', '€20 per 1 PC · tax 0I · planned delivery 5 days · standard'),

-- 6. BOM et production versions restantes (renumérotées le 04.12.2026)
('BOM', '220002-P2AN', '{T2-220002 / P2AN}',        'OLED screen', 'P2AN', 'CS01', null,    'usage 1 · valid from 01.11.2026 · 1 × 220003 polymer plate · 1 × 120002 power unit'),
('BOM', '320001-P2BR', '{T2-320001 / P2BR · P2BX}', 'LED TV',      'P2BR', 'CS01', null,    'usage 1 · valid from 01.11.2026 · 1 × 220001 LED screen · 1 × 120003 TV remote · 1 × 120004 TV stand · 2 × 220004 speaker · 1 × 420002 printed box'),
('BOM', '320001-P2BX', '{}',                        'LED TV',      'P2BX', 'CS01', 'Mazen', 'usage 1 · valid from 01.11.2026 · 1 × 220001 LED screen · 1 × 120003 TV remote · 1 × 120004 TV stand · 2 × 220004 speaker · 1 × 420002 printed box'),
('BOM', '320002-P2AN', '{T2-320002 / P2AN}',        'OLED TV',     'P2AN', 'CS01', null,    'usage 1 · valid from 01.11.2026 · 1 × 220002 OLED screen · 1 × 120003 TV remote · 1 × 120004 TV stand · 2 × 220004 speaker · 1 × 420002 printed box'),
('BOM', '320003-P2BR', '{T2-320003 / P2BR}',        'Soundbar',    'P2BR', 'CS01', null,    'usage 1 · valid from 01.11.2026 · 1 × 120005 soundbar casing · 4 × 220004 speaker'),
('Production version', '220002-P2AN-0001', '{0001 · T2-220002 / P2AN}', 'T2 OLED screen PV1', null, 'C223', null, '0001 · valid 01.11.2026–31.12.9999 · lot 1–99,999,999 · alt. BOM 1 · usage 1'),
('Production version', '320001-P2BR-0001', '{0001 · T2-320001 / P2BR}', 'T2 LED TV PV1',      null, 'C223', null, '0001 · valid 01.11.2026–31.12.9999 · lot 1–99,999,999 · alt. BOM 1 · usage 1'),
('Production version', '320001-P2BX-0001', '{0001 · T2-320001 / P2BX}', 'T2 LED TV PV1',      null, 'C223', null, '0001 · valid 01.11.2026–31.12.9999 · lot 1–99,999,999 · alt. BOM 1 · usage 1'),
('Production version', '320002-P2AN-0001', '{0001 · T2-320002 / P2AN}', 'T2 OLED TV PV1',     null, 'C223', null, '0001 · valid 01.11.2026–31.12.9999 · lot 1–99,999,999 · alt. BOM 1 · usage 1'),
('Production version', '320003-P2BR-0001', '{0001 · T2-320003 / P2BR}', 'T2 Soundbar PV1',    null, 'C223', null, '0001 · valid 01.11.2026–31.12.9999 · lot 1–99,999,999 · alt. BOM 1 · usage 1');

-- 1. Ancien numéro → nouveau (seulement si le nouveau n'existe pas encore)
update public.master_data m
   set cle = s.cle
  from _md_src s
 where m.type = s.type
   and upper(m.cle) in (select upper(k) from unnest(s.old_keys) k)
   and not exists (
     select 1 from public.master_data n
      where n.type = s.type and upper(n.cle) = upper(s.cle)
   );

-- 2. Mise à jour des lignes existantes (rien n'est écrit si les valeurs sont déjà les bonnes)
update public.master_data m
   set nom        = s.nom,
       lien       = coalesce(s.lien, m.lien),
       tcode      = s.tcode,
       resp       = coalesce(s.resp, m.resp),
       etat       = 'cree',
       remarque   = s.remarque,
       updated_at = now()
  from _md_src s
 where m.type = s.type
   and ((s.cle <> '' and upper(m.cle) = upper(s.cle))
     or (s.cle = '' and m.cle = '' and m.nom = s.nom))
   and (m.nom, m.lien, m.tcode, m.resp, m.etat, m.remarque)
       is distinct from (s.nom, coalesce(s.lien, m.lien), s.tcode, coalesce(s.resp, m.resp), 'cree', s.remarque);

-- 3. Création des lignes absentes
insert into public.master_data (type, cle, nom, ref, lien, tcode, resp, etat, remarque)
select s.type, s.cle, s.nom, '', coalesce(s.lien, ''), s.tcode, coalesce(s.resp, ''), 'cree', s.remarque
  from _md_src s
 where not exists (
   select 1 from public.master_data m
    where m.type = s.type
      and ((s.cle <> '' and upper(m.cle) = upper(s.cle))
        or (s.cle = '' and m.cle = '' and m.nom = s.nom))
 );

-- 4. Anciens BP de Moad créés en « Person » par erreur : archivés, pas supprimés (s'ils existent)
update public.master_data
   set etat = 'prevu',
       remarque = 'Created as Person by mistake – archived, replaced by 102003 / 102903 / 220905',
       updated_at = now()
 where type in ('Business partner fournisseur', 'Business partner client')
   and cle in ('102002', '102901', '220902')
   and (etat, remarque) is distinct from
       ('prevu', 'Created as Person by mistake – archived, replaced by 102003 / 102903 / 220905');

drop table if exists _md_src;
