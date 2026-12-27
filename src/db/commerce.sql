CREATE TABLE public.cart_items (
  profile_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  dish_id text REFERENCES public.dishes(id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (profile_id, dish_id)
);

-- Only the latest preview for each customer can be used.
CREATE TABLE public.order_previews (
  profile_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  confirmation_id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  snapshot jsonb NOT NULL,
  first_confirmed boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL DEFAULT clock_timestamp() + interval '5 minutes'
);

CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  confirmation_id uuid UNIQUE NOT NULL,
  receipt jsonb NOT NULL,
  placed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  cancelled_at timestamptz
);
CREATE INDEX orders_by_customer ON public.orders(profile_id, placed_at DESC);

-- Only our authenticated server services may access these tables.
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_previews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cart_items, public.order_previews, public.orders FROM anon, authenticated;
