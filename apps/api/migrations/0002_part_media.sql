-- A picture and the maker's product page for each part (both optional).
-- image is a path under the web app's /parts/ folder (downloaded by `npm run images`) or an https URL.
alter table parts add column image text;
alter table parts add column maker_url text;
