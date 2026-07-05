-- Seed data for development/testing

INSERT INTO departments (name) VALUES
  ('Cutting Department') ON CONFLICT DO NOTHING,
  ('Sewing Department') ON CONFLICT DO NOTHING,
  ('Iron Department') ON CONFLICT DO NOTHING,
  ('Warehouse Department') ON CONFLICT DO NOTHING;

INSERT INTO styles (code, description) VALUES
  ('0310', 'Basic Tee'),
  ('7985', 'Polo Shirt')
ON CONFLICT DO NOTHING;
