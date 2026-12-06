-- Gera descrições em português a partir do nome (já traduzido) de cada produto.
-- Uso:  select gerar_descricao_pt(name, category) from products ...

create or replace function public.limpar_texto_pt(t text) returns text
language sql immutable as $$
  select trim(regexp_replace(regexp_replace(coalesce(t, ''), '[​‌‍﻿]', '', 'g'), '\s+', ' ', 'g'));
$$;

create or replace function public.maiuscula_pt(t text) returns text
language sql immutable as $$
  select upper(left(t, 1)) || substr(t, 2);
$$;

-- Corrige palavras que ficaram em espanhol ou mal traduzidas nos nomes
create or replace function public.corrigir_palavras_pt(t text) returns text
language plpgsql immutable as $$
declare
  r text := t;
begin
  r := regexp_replace(r, '\mrodillo de tinta\M', 'rolo de tinta', 'gi');
  r := regexp_replace(r, '\mbote residual\M', 'recipiente de resíduos', 'gi');
  r := regexp_replace(r, '\mtransfer belt\M', 'correia de transferência', 'gi');
  r := regexp_replace(r, '\munidade revelador\M', 'unidade de revelação', 'gi');
  r := regexp_replace(r, '\mfusor\M', 'unidade de fusão', 'gi');
  r := regexp_replace(r, '\mimpresi[oó]n\M', 'impressão', 'gi');
  r := regexp_replace(r, '\msublimaci[oó]n\M', 'sublimação', 'gi');
  r := regexp_replace(r, '\mgen[eé]rica\M', 'genérica', 'gi');
  r := regexp_replace(r, '\mgen[eé]rico\M', 'genérico', 'gi');
  r := regexp_replace(r, '\mimagen\M', 'imagem', 'gi');
  r := regexp_replace(r, '\marrastre\M', 'arrasto', 'gi');
  r := regexp_replace(r, '\mresiduos\M', 'resíduos', 'gi');
  r := regexp_replace(r, '\moriginales\M', 'originais', 'gi');
  r := regexp_replace(r, '\mErgonômico\M', 'Ergonómico', 'g');
  r := regexp_replace(r, '\mergonômico\M', 'ergonómico', 'g');
  return r;
end;
$$;

-- Consumíveis de impressão: toners, tinteiros, tambores, caixas de resíduos, packs
create or replace function public.descricao_consumivel_pt(p_name text) returns text
language plpgsql immutable as $$
declare
  n text := limpar_texto_pt(p_name);
  pos int;
  prefixo text;
  resto text;
  cor text;
  tipo text;
  refs text;
  original boolean;
  compativel boolean;
  impressoras text;
  frase_cor text := '';
  d text;
begin
  pos := regexp_instr(n, '\m(pack de \d+ |cartuchos? de |garrafas? de |tambor de |caixa de |cabeça |kit de |unidade de |fita |recipiente |cinta )', 1, 1, 0, 'i');
  if pos = 0 then
    return null;
  end if;

  prefixo := trim(left(n, pos - 1));
  resto := substr(n, pos);
  original := resto ~* '\moriginal' ;
  compativel := n ~* '(compat[ií]vel|gen[eé]ric|universal)';

  cor := substring(prefixo from '(?i)\s((?:preto|negro|ciano|magenta|amarelo|vermelho|azul|verde|cinzento|cinza|cor|cores|tricolor|branco|laranja|violeta|rosa|dourado|prateado|transparente)(?:\s(?:claro|escuro|fotogr[aá]fico|foto|mate|vivo|intenso|light))?)$');
  if cor is not null then
    prefixo := trim(left(prefixo, length(prefixo) - length(cor)));
    cor := lower(cor);
    frase_cor := case when cor in ('cor', 'cores', 'tricolor') then ' tricolor' else ' ' || cor end;
  end if;

  -- tipo de consumível, sem "original/compatível" nem referências
  tipo := lower(resto);
  tipo := split_part(tipo, ' - ', 1);
  tipo := regexp_replace(tipo, '\s*\(drum\)', '', 'gi');
  tipo := regexp_replace(tipo, '\s+(originais|originales|original|compat[ií]vel|gen[eé]ric[oa]s?|universal)\M.*$', '', 'i');
  tipo := replace(tipo, 'imagen', 'imagem');
  tipo := replace(tipo, 'impressão original', 'impressão');
  tipo := trim(tipo);

  -- referências
  if n ~* 'substitui ' then
    refs := substring(n from '(?i)substitui (.*)$');
    refs := regexp_replace(refs, '\s*(\(drum\)|compat[ií]vel|gen[eé]ric[oa]).*$', '', 'i');
  elsif original and position(' - ' in n) > 0 then
    refs := regexp_replace(n, '^.* - ', '');
    refs := regexp_replace(refs, '\s*\(drum\)\s*', '', 'gi');
  end if;
  refs := nullif(trim(replace(coalesce(refs, ''), '/', ', ')), '');

  impressoras := case
    when tipo ~ '(tinta|gel)' then 'impressoras de jato de tinta'
    when tipo ~ 'fita' then 'impressoras matriciais'
    else 'impressoras laser'
  end;

  if original then
    d := maiuscula_pt(tipo) || ' original ' || prefixo || frase_cor
      || coalesce(case when refs like '%,%' then ' (referências ' else ' (referência ' end || refs || ')', '') || '. '
      || 'Consumível original do fabricante, desenvolvido para funcionar na perfeição com a impressora e garantir uma qualidade de impressão consistente do primeiro ao último documento.';
  elsif compativel or refs is not null then
    d := maiuscula_pt(tipo) || ' compatível ' || prefixo || frase_cor || ', para ' || impressoras || '. '
      || case when refs is not null
           then 'Substitui o consumível original com ' || case when refs like '%,%' then 'as referências ' else 'a referência ' end || refs || ', '
           else 'É uma alternativa ao consumível original, '
         end
      || case when tipo ~ '(toner|tinta|tambor)' then 'com uma impressão nítida e regular a um preço mais económico.' else 'a um preço mais económico.' end
      || ' Consumível novo, pronto a instalar.';
  else
    d := maiuscula_pt(tipo) || ' ' || prefixo || frase_cor || ', para ' || impressoras || '.';
  end if;

  if tipo ~ '^pack' then
    d := d || ' O pack inclui várias unidades, ideal para ter sempre consumível de reserva.';
  elsif tipo ~ 'garrafa' then
    d := d || ' Garrafa de tinta para impressoras com sistema de depósitos recarregáveis.';
  elsif tipo ~ 'resíduos|residuos' then
    d := replace(d, 'Caixa de residuos', 'Caixa de resíduos');
    d := d || ' Recolhe o toner ou a tinta excedente e deve ser substituída quando a impressora o indicar.';
  elsif tipo ~ 'tambor' then
    d := d || ' O tambor transfere a imagem para o papel e tem uma duração superior à do toner.';
  end if;

  return d;
end;
$$;

-- Outros consumíveis (unidades de fusão, kits de manutenção, rolos de tinta...)
create or replace function public.descricao_consumivel_outro_pt(p_name text) returns text
language plpgsql immutable as $$
declare
  n text := corrigir_palavras_pt(limpar_texto_pt(p_name));
  titulo text := trim(split_part(n, ' - ', 1));
  resto text := nullif(trim(substr(n, length(split_part(n, ' - ', 1)) + 4)), '');
  original boolean := n ~* '\moriginal';
  compativel boolean := n ~* '(compat[ií]vel|gen[eé]ric)';
  refs text;
begin
  titulo := trim(regexp_replace(titulo, '\s+(original|compat[ií]vel|gen[eé]ric[oa])\s*$', '', 'i'));
  if n ~* 'substitui ' then
    refs := substring(n from '(?i)substitui (.*)$');
  elsif resto is not null then
    refs := resto;
  end if;
  refs := nullif(trim(replace(regexp_replace(coalesce(refs, ''), '\s*(\(drum\)|compat[ií]vel|gen[eé]ric[oa]).*$', '', 'i'), '/', ', ')), '');

  return titulo
    || case when original then ' original' when compativel then ' compatível' else '' end || '.'
    || coalesce(' Referência: ' || refs || '.', '')
    || case
         when original then ' Peça original do fabricante, para manter a impressora a funcionar nas melhores condições.'
         when compativel then ' Alternativa económica à peça original, nova e pronta a instalar.'
         else ' Consumível para manter o equipamento a funcionar nas melhores condições.'
       end;
end;
$$;

-- Filamentos 3D:  "Filamento 3D PETG - Diametro 1.75mm - Bobina 1kg - cor cinzento"
create or replace function public.descricao_filamento_pt(p_name text) returns text
language plpgsql immutable as $$
declare
  n text := limpar_texto_pt(p_name);
  material text := trim(substring(n from '(?i)^filamento 3d\s+([^-]+)'));
  diametro text := substring(n from '(?i)di[aâ]metro\s+([\d.,]+\s*mm)');
  peso text := substring(n from '(?i)bobina\s+(?:de\s+)?([\d.,]+\s*k?g)');
  cor text := trim(substring(n from '(?i)\mcor\s+(.+)$'));
begin
  return 'Filamento para impressão 3D em ' || coalesce(material, 'material técnico')
    || coalesce(', com ' || replace(diametro, '.', ',') || ' de diâmetro', '')
    || coalesce(', em bobina de ' || peso, '')
    || coalesce(', na cor ' || cor, '') || '. '
    || 'Enrolamento regular para uma alimentação contínua da impressora e resultados consistentes em cada peça.';
end;
$$;

-- Impressoras: características tiradas do nome
create or replace function public.descricao_impressora_pt(p_name text) returns text
language plpgsql immutable as $$
declare
  n text := limpar_texto_pt(p_name);
  caracts text[] := array[]::text[];
  ppm text := substring(n from '(?i)(\d+)\s*ppm');
begin
  if n ~* 'multifun' then caracts := caracts || 'multifunções (imprime, copia e digitaliza)'::text; end if;
  if n ~* 'laser' then caracts := caracts || 'tecnologia laser'::text;
  elsif n ~* '(jato|jacto|tinta|ecotank|pixma|expression|workforce|deskjet|officejet)' then caracts := caracts || 'impressão a jato de tinta'::text; end if;
  if n ~* 'monocrom' then caracts := caracts || 'impressão a preto e branco'::text;
  elsif n ~* '(\mcor\M|color)' then caracts := caracts || 'impressão a cores'::text; end if;
  if n ~* 'duplex' then caracts := caracts || 'impressão frente e verso automática'::text; end if;
  if n ~* 'wi-?fi' then caracts := caracts || 'ligação sem fios (Wi-Fi)'::text; end if;
  if n ~* '\mfax\M' then caracts := caracts || 'fax'::text; end if;
  if n ~* '\mA3' then caracts := caracts || 'formato até A3'::text; end if;
  if n ~* 'fotogr' then caracts := caracts || 'indicada para impressão de fotografias'::text; end if;
  if n ~* '(tela|ecrã).{0,20}t(oque|átil)' then caracts := caracts || 'ecrã tátil'::text; end if;
  if ppm is not null then caracts := caracts || ('até ' || ppm || ' páginas por minuto'); end if;

  return n || '.'
    || case when array_length(caracts, 1) > 0
         then ' Principais características: ' || array_to_string(caracts, ', ') || '.'
         else '' end
    || ' Uma opção fiável para casa, escritório ou pequenas empresas.';
end;
$$;

-- Papelaria, rolos térmicos e outros: o nome é dividido em "título - característica - ... - cor"
create or replace function public.descricao_generica_pt(p_name text, p_category text) returns text
language plpgsql immutable as $$
declare
  n text := limpar_texto_pt(p_name);
  partes text[] := string_to_array(n, ' - ');
  titulo text := trim(partes[1]);
  caracts text[] := array[]::text[];
  cor text;
  p text;
  i int;
  fecho text;
  t text := lower(n);
begin
  for i in 2 .. coalesce(array_length(partes, 1), 1) loop
    p := trim(partes[i]);
    if p = '' then continue; end if;
    if p ~* '^(cores (variadas|sortidas|diversas)|multicolorido|multicor|modelos e cores variados)$' then
      cor := lower(p);
    elsif p ~* '^(cor|cores|núcleos?|nucleos?)\s' then
      cor := regexp_replace(p, '^(cor|cores|núcleos?|nucleos?)\s+', '', 'i');
    elsif p ~* '\s(cor)$' then
      cor := regexp_replace(p, '\s+cor$', '', 'i');
    else
      caracts := caracts || p;
    end if;
  end loop;

  fecho := case
    when p_category = 'Rolos Térmicos' or t ~ 'térmico|termico' then
      'Papel térmico para terminais de pagamento, caixas registadoras e impressoras de talões: imprime sem tinta e com boa legibilidade.'
    when t ~ '\m(caneta|esferogr|roller|marcador|fluorescente|lápis|lapis|lapiseira|giz\M|pincel|corretor|corretiv)' then
      'Ideal para escrever, sublinhar e organizar apontamentos na escola, no escritório ou em casa.'
    when t ~ '\m(pasta|arquivador|dossier|capas?\M|classificador|envelope|bolsa de|separador|divisória)' then
      'Ajuda a manter documentos arrumados e protegidos.'
    when t ~ '\m(caderno|bloco|agenda|recarga|folhas|post-it|notas adesivas)' then
      'Prático para tirar notas e organizar o dia a dia, na escola ou no trabalho.'
    when t ~ '\m(mochila|estojo|lancheira|sacos?\M|malas?\M)' then
      'Resistente e prático para levar todos os dias.'
    when t ~ '\m(calculadora)' then
      'Fiável para estudantes e profissionais.'
    when t ~ '\m(papel|cartolina|cartão|cartões|fotográfico)' then
      'Papel de qualidade para impressão, trabalhos manuais e apresentações.'
    when t ~ '\m(tempera|guache|aguarela|acrílic|tintas?\M|plasticina|massas?\M|colas?\M|tesoura|artesanato|desenho)' then
      'Perfeito para trabalhos manuais, artes plásticas e projetos criativos.'
    when t ~ '\m(agrafador|agrafos|clipes|furador|fita adesiva|x-acto|x-ato|cortador|guilhotina|elástico)' then
      'Um básico de escritório para o trabalho de todos os dias.'
    else
      'Produto de qualidade para a escola, o escritório ou a casa.'
  end;

  return titulo || '.'
    || case when array_length(caracts, 1) > 0
         then ' Características: ' || array_to_string(caracts, '; ') || '.'
         else '' end
    || coalesce(' Cor: ' || cor || '.', '')
    || ' ' || fecho;
end;
$$;

create or replace function public.gerar_descricao_pt(p_name text, p_category text) returns text
language plpgsql immutable as $$
declare
  d text;
begin
  if p_name ~* '^\s*filamento 3d' then
    return descricao_filamento_pt(p_name);
  end if;
  if p_category = 'Impressoras' then
    return corrigir_palavras_pt(descricao_impressora_pt(p_name));
  end if;
  if p_category in ('Toners', 'Tinteiros', 'Consumíveis') then
    d := descricao_consumivel_pt(p_name);
    if d is null then
      d := descricao_consumivel_outro_pt(p_name);
    end if;
    return corrigir_palavras_pt(d);
  end if;
  return corrigir_palavras_pt(descricao_generica_pt(p_name, p_category));
end;
$$;
