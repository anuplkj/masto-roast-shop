import { afterEach, expect, it, vi } from "vitest";
import { customerDestination, googleEnabled, googleOptions } from "@/lib/customerLogin";

afterEach(() => { vi.unstubAllGlobals(); });

it("uses the shop's Google callback without requesting mailbox permissions", () => {
  expect(googleOptions("https://mastoportal.vercel.app")).toEqual({
    provider:"google", options:{redirectTo:"https://mastoportal.vercel.app/login",queryParams:{prompt:"select_account"}}
  });
});

it("only returns to known customer pages", () => {
  for(const path of ["/admin","//example.org","https://example.org","/\\example.org",null]) {
    expect(customerDestination(path)).toBe("/account");
  }
  expect(customerDestination("/checkout")).toBe("/checkout");
});

it("only offers Google after the shop enables the provider", async () => {
  const request=vi.fn();
  vi.stubGlobal("fetch",request);
  for(const google of [true,false,undefined]) {
    request.mockResolvedValueOnce({ok:true,json:async()=>({external:{google}})});
    expect(await googleEnabled(new AbortController().signal)).toBe(google===true);
  }
  request.mockRejectedValueOnce(new Error("offline"));
  expect(await googleEnabled(new AbortController().signal)).toBe(false);
});
