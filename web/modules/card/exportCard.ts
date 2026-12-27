import type { CardKind } from "./caption";
import { CARD, drawCard, drawTeamPicture, drawTeamSide, TEAM_PICTURE } from "./draw";
import type { CardPerson } from "./person";

let logo: Promise<HTMLImageElement | null> | undefined;
const loadLogo = () =>
  (logo ??= new Promise((done) => {
    const image = new Image();
    image.onload = () => done(image);
    image.onerror = () => done(null); // a card without the logo beats no card
    image.src = "/brand/eicon.png";
  }));

/** A canvas draws with whatever fonts are ready, so wait for ours first. */
async function prepare(team: readonly CardPerson[]) {
  const text = team.map((p) => p.name + p.team).join("");
  const fonts = [
    '500 34px "Space Grotesk"',
    '600 34px "Space Grotesk"',
    '700 34px "Space Grotesk"',
    'italic 500 58px "Cormorant Garamond"',
    '600 29px "Cormorant Garamond"',
  ];
  const [image] = await Promise.all([
    loadLogo(),
    ...fonts.map((f) => document.fonts.load(f, text + "XII").catch(() => [])),
  ]);
  return image;
}

function paint(
  width: number,
  height: number,
  scale: number,
  draw: (c: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("This browser cannot draw the card.");
  c.scale(scale, scale);
  draw(c);
  return canvas;
}

export async function paintFront(person: CardPerson, scale = 1) {
  const image = await prepare([person]);
  return paint(CARD.width, CARD.height, scale, (c) => drawCard(c, person, { logo: image }));
}
export async function paintBack(team: readonly CardPerson[]) {
  await prepare(team);
  return paint(CARD.width, CARD.height, 1, (c) => drawTeamSide(c, team));
}

/** post: 1080 x 1350 for a feed. print: twice that. team: 2160 x 1080, every card in one gear train. */
export async function exportCard(
  team: readonly CardPerson[],
  index: number,
  kind: CardKind,
): Promise<Blob> {
  let canvas: HTMLCanvasElement;
  if (kind === "team") {
    const image = await prepare(team);
    canvas = paint(TEAM_PICTURE.width, TEAM_PICTURE.height, 1, (c) =>
      drawTeamPicture(c, team, image),
    );
  } else canvas = await paintFront(team[index], kind === "print" ? 2 : 1);
  return new Promise((done, fail) =>
    canvas.toBlob(
      (b) => (b ? done(b) : fail(new Error("The picture could not be made."))),
      "image/png",
    ),
  );
}
