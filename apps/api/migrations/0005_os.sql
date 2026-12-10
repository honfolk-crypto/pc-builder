-- Operating systems join the catalogue as category 'os'.
alter table parts drop constraint if exists parts_category_check;
alter table parts add constraint parts_category_check check (category in ('case','mobo','cpu','cool','ram','gpu','stor','psu','fan','os','mon'));
