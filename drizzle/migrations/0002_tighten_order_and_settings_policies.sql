CREATE OR REPLACE FUNCTION public.can_add_order_item(_order_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = _order_id
      AND o.status = 'pending'
      AND o.created_at > now() - interval '1 hour'
      AND ((o.user_id IS NULL AND auth.uid() IS NULL) OR o.user_id = auth.uid())
  )
$$;
REVOKE EXECUTE ON FUNCTION public.can_add_order_item(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.can_add_order_item(uuid) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Anyone can create orders" ON public.orders;
CREATE POLICY "Customers create own pending orders" ON public.orders FOR INSERT TO anon, authenticated
WITH CHECK (
  ((user_id IS NULL AND (select auth.uid()) IS NULL) OR user_id = (select auth.uid()))
  AND status = 'pending' AND subtotal >= 0 AND shipping_fee >= 0 AND discount >= 0 AND total >= 0
);

DROP POLICY IF EXISTS "Anyone can insert order items" ON public.order_items;
CREATE POLICY "Customers add items to own new orders" ON public.order_items FOR INSERT TO anon, authenticated
WITH CHECK (quantity > 0 AND unit_price >= 0 AND public.can_add_order_item(order_id));

DROP POLICY IF EXISTS "Anyone can view anon settings" ON public.site_settings;
DROP POLICY IF EXISTS "Signed-in view settings" ON public.site_settings;
CREATE POLICY "Public store settings are readable" ON public.site_settings FOR SELECT TO anon, authenticated USING (id = 1);