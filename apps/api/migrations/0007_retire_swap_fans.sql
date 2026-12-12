-- Noctua chromax.black.swap fans were duplicates of the standard fans (same size and specs) and have left parts.json.
-- Seeding only adds and updates parts, so remove them here; their offers and price history go with them (on delete
-- cascade). Saved builds that name them open with the standard fan instead (see packages/shared/src/retired.ts).
delete from parts where slug in (
  'fan-noctua-nf-a12x25-pwm-chromax-black-swap',
  'fan-noctua-nf-a12x15-pwm-chromax-black-swap',
  'fan-noctua-nf-a14-pwm-chromax-black-swap',
  'fan-noctua-nf-f12-pwm-chromax-black-swap',
  'fan-noctua-nf-s12a-pwm-chromax-black-swap'
);
