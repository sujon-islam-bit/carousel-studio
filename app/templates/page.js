import Link from "next/link";
import Shell from "@/components/Shell";
import { TEMPLATES } from "@/lib/templates";

const DESC = {
  1: "Ekta boro khobor er poster — chobi + gradient + headline",
  2: "Cover er upor gol frame e arekta chobi/screenshot",
  3: "Roundup er proti slide — card + headline",
  4: "Sudhu boro card — kono lekha nai",
  5: "Upore lekha + bold CTA, niche card (tips/resource)",
  6: "Onek khobor er cover — saptaher roundup er jonno",
  7: "End card — shesh slide (photo + follow line)",
  8: "Photo + niche lekha — simple post",
  9: "Reel er frame (9:16) — Tech Skills style: header + headline + clip",
  10: "Reel (9:16) — kalo frame, gol card e clip + watermark (Energise Motiv style)",
  11: "Video carousel — upor e video, niche headline band",
  12: "Video Text — lock kora video frame + preset (X Card / Empire)",
  13: "Evolving X Post — full-slide X post card",
  14: "Prompt Slide — label + headline + prompt.md box",
  15: "Quote Card — LinkedIn personal, Dan Koe style (photo + nam + blue tick)",
};

export default function TemplatesPage() {
  return (
    <Shell>
      <h1>Templates</h1>
      <div className="sub">15 ta template — prottekta alada kaj er। Ekta beche Editor e khule jabe।</div>
      <div style={{ height: 18 }} />
      <div className="grid">
        {TEMPLATES.map((t) => (
          <div className="card" key={t.id}>
            <img src={t.thumb} alt="" style={t.id === 9 || t.id === 10 ? { aspectRatio: "9 / 16", objectFit: "cover" } : undefined} />
            <div className="cbody">
              <b>{t.id} · {t.name}</b>
              <span>{DESC[t.id]}</span>
              <br />
              <Link className="use" href={`/editor?tpl=${t.id}`}>Use koro</Link>
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}
