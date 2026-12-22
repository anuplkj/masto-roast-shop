import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Checkout from "../pages/Checkout";
import OrderConfirmation from "../pages/OrderConfirmation";

const mock = vi.hoisted(() => ({
  rpc: vi.fn(), invoke: vi.fn(), purchased: vi.fn(), member: false,
  user: { id: "member" },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: mock.rpc, functions: { invoke: mock.invoke },
    from: () => ({ select: () => ({ eq: () => ({ order: () => ({ limit: () => ({
      maybeSingle: async () => ({ data: null }),
    }) }) }) }) }),
  },
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mock.member ? mock.user : null, loading: false }) }));
vi.mock("@/hooks/useSettings", () => ({ useSettings: () => ({ data: { shipping_flat_rate: 200, free_shipping_threshold: 3000 } }) }));
vi.mock("@/context/CartContext", () => ({ useCart: () => ({
  purchased: mock.purchased, subtotal: 850, items: [{ productId: "p", weight: "250g", qty: 1 }],
  productsById: new Map([["p",{ name: "Test coffee", variants: [{weight:"250g",price_npr:850}] }]]),
}) }));
vi.mock("@/components/Header", () => ({default: () => null}));
vi.mock("@/components/Footer", () => ({default: () => null}));
vi.mock("@/components/SEO", () => ({default: () => null}));
vi.mock("@/components/OrderSuccessDialog", () => ({default: ({open}: {open:boolean}) => open ? <p>Verified success</p> : null}));

function mount(path = "/checkout") {
  return render(<QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={[path]}><Routes>
      <Route path="/checkout" element={<Checkout />} />
      <Route path="/order/:id" element={<OrderConfirmation />} />
    </Routes></MemoryRouter>
  </QueryClientProvider>);
}

beforeEach(() => {
  mock.member = false;
  vi.clearAllMocks();
  sessionStorage.clear();
  mock.invoke.mockResolvedValue({ error: new Error("no sender") });
});
afterEach(cleanup);

describe("Checkout and receipt", () => {
  it.each([false,true])("verifies the receipt before success, member=%s", async member => {
    mock.member = member;
    mock.rpc.mockImplementation(async (name: string) => name === "place_order" ?
      { data: "order-id" } : { data: {
        order: { id:"order-id", subtotal:850, total:850, shipping:0, status:"new", delivery:"pickup", payment:"cod" },
        items:[{id:"i",product_name:"Test coffee",unit_price:850,weight:"250g",qty:1}],
      } });
    const {container} = mount();
    await screen.findByText("Place order");
    const inputs = container.querySelectorAll("input");
    fireEvent.change(inputs[0],{target:{value:"Test buyer"}});
    fireEvent.change(inputs[1],{target:{value:"0000000000"}});
    fireEvent.click(screen.getByRole("radio",{name:/Local pickup/}));
    const form = container.querySelector("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(await screen.findByText("Verified success")).toBeInTheDocument();
    expect(mock.purchased).toHaveBeenCalledTimes(1);
    expect(mock.rpc.mock.calls.map(c=>c[0])).toEqual(["place_order","order_receipt"]);
    expect(mock.rpc.mock.calls[0][1].p_order.total).toBe(850);
    expect(mock.rpc.mock.calls[1][1].p_key).toBe(member ? null : mock.rpc.mock.calls[0][1].p_key);
    expect(mock.invoke).toHaveBeenCalledTimes(1);
  });
  it("rejects a success flag without an authorized receipt", async () => {
    mock.rpc.mockResolvedValue({data:null});
    mount("/order/missing?success=1");
    expect(await screen.findByText("Receipt unavailable")).toBeInTheDocument();
    expect(screen.queryByText("Verified success")).toBeNull();
    expect(mock.purchased).not.toHaveBeenCalled();
  });
});
