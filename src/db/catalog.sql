CREATE TABLE IF NOT EXISTS public.restaurants (
  id text PRIMARY KEY,
  name text NOT NULL,
  city text NOT NULL,
  cuisine text NOT NULL,
  description text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  rating real NOT NULL,
  open_hours text NOT NULL,
  is_open boolean NOT NULL,
  price_band integer NOT NULL
);

CREATE TABLE IF NOT EXISTS public.dishes (
  id text PRIMARY KEY,
  restaurant_id text NOT NULL REFERENCES public.restaurants(id),
  name text NOT NULL,
  veg_type text NOT NULL CHECK (veg_type IN ('veg','egg','nonveg')),
  jain_friendly boolean NOT NULL,
  spice_level integer NOT NULL CHECK (spice_level BETWEEN 0 AND 5),
  allergens text[] NOT NULL,
  price integer NOT NULL CHECK (price > 0),
  prep_minutes integer NOT NULL CHECK (prep_minutes > 0),
  rating real NOT NULL
);

CREATE INDEX IF NOT EXISTS dishes_restaurant_idx ON public.dishes(restaurant_id);
-- The server reads the catalog. No direct access from browser clients.
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dishes ENABLE ROW LEVEL SECURITY;
