import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LanguageProvider } from "../../contexts/LanguageContext";
import ReelPlayer from "./ReelPlayer";

let play;
let pause;

beforeEach(() => {
  localStorage.clear();
  play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});

function renderPlayer(props) {
  const ui = (p) => (
    <LanguageProvider>
      <ReelPlayer active reducedMotion={false} {...p} />
    </LanguageProvider>
  );
  const result = render(ui(props));
  return { ...result, rerenderWith: (p) => result.rerender(ui(p)) };
}

const video = () => document.querySelector("video");

describe("ReelPlayer", () => {
  it("plays while active and pauses when it stops being active", async () => {
    const { rerenderWith } = renderPlayer({});
    await waitFor(() => expect(play).toHaveBeenCalled());

    rerenderWith({ active: false });
    expect(pause).toHaveBeenCalled();
  });

  it("does not autoplay with reduced motion and offers a play button", () => {
    renderPlayer({ reducedMotion: true });
    expect(play).not.toHaveBeenCalled();
    expect(video().autoplay).toBe(false);
    expect(screen.getByRole("button", { name: "Reproduzir" })).toBeInTheDocument();
  });

  it("shows the play button when the browser refuses autoplay", async () => {
    play.mockRejectedValue(new DOMException("blocked", "NotAllowedError"));
    renderPlayer({});
    expect(await screen.findByRole("button", { name: "Reproduzir" })).toBeInTheDocument();
  });

  it("is muted by default and toggles sound", () => {
    renderPlayer({});
    expect(video().muted).toBe(true);
    const sound = screen.getByRole("button", { name: "Ativar som" });
    expect(sound).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(sound);

    expect(video().muted).toBe(false);
    expect(screen.getByRole("button", { name: "Desativar som" })).toHaveAttribute("aria-pressed", "true");
  });

  it("uses the reel file with its poster", () => {
    renderPlayer({});
    expect(video().getAttribute("src")).toBe("/video/bold-collection.mp4");
    expect(video().getAttribute("poster")).toBe("/video/bold-collection-poster.jpg");
    expect(video().loop).toBe(true);
  });

  it("pauses and resumes when the video itself is tapped", async () => {
    renderPlayer({});
    await waitFor(() => expect(play).toHaveBeenCalled());

    fireEvent.click(video());
    expect(pause).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Reproduzir" })).toBeInTheDocument();

    play.mockClear();
    fireEvent.click(video());
    await waitFor(() => expect(play).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: "Pausar" })).toBeInTheDocument();
  });

  it("acts as a button to reopen the video when compact", () => {
    const onExpand = vi.fn();
    renderPlayer({ compact: true, onExpand });
    fireEvent.click(screen.getByRole("button", { name: "Abrir vídeo" }));
    expect(onExpand).toHaveBeenCalledTimes(1);
  });
});
