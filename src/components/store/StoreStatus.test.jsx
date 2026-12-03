import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { LanguageProvider } from "../../contexts/LanguageContext";
import StoreStatus from "./StoreStatus";

function renderStatus(props) {
  render(
    <LanguageProvider>
      <StoreStatus loading={false} error={null} empty={false} onRetry={vi.fn()} {...props} />
    </LanguageProvider>,
  );
}

describe("StoreStatus", () => {
  it("explains an empty collection and offers WhatsApp", () => {
    renderStatus({ empty: true });
    expect(screen.getByText("A coleção estará disponível em breve.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Falar no WhatsApp" })).toBeInTheDocument();
  });

  it("renders nothing when products loaded fine", () => {
    renderStatus({});
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("presents a store that is not configured yet as coming soon", () => {
    renderStatus({ error: { kind: "config" } });
    expect(screen.getByText("A coleção estará disponível em breve.")).toBeInTheDocument();
    expect(screen.queryByText("Não foi possível carregar a coleção.")).not.toBeInTheDocument();
  });

  it("hides retry for a configuration error but keeps WhatsApp", () => {
    renderStatus({ error: { kind: "config" } });
    expect(screen.queryByRole("button", { name: "Tentar novamente" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Falar no WhatsApp" })).toBeInTheDocument();
  });
});
