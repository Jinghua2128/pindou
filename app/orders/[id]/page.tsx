import { OrderConfirmation } from "@/components/orders/OrderConfirmation";
export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ cancelled?: string | string[] }>;
}) {
  const { id } = await params;
  return (
    <OrderConfirmation
      key={id}
      id={id}
      cancelled={(await searchParams).cancelled === "1"}
    />
  );
}
