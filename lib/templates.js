export const ACCENTS = {
  blue: "#5C8CF0",
  yellow: "#FFD84D",
};

export const HANDLE = "thealgorithm.ai";

export const TEMPLATES = [
  { id: 1, key: "cover", name: "Main Cover", bn: "Chobi + headline", thumb: "/demo/demo-cover.jpg", needs: ["image", "headline"] },
  { id: 2, key: "coverGol", name: "Cover + Gol Chobi", bn: "Gol frame e arekta chobi", thumb: "/demo/demo-cover.jpg", needs: ["image", "image2", "headline"] },
  { id: 3, key: "news", name: "Khobor Page", bn: "Card + headline (roundup)", thumb: "/demo/demo-news.jpg", needs: ["image", "headline"] },
  { id: 4, key: "media", name: "Sudhu Media Page", bn: "Sudhu boro card — kono lekha nai", thumb: "/demo/demo-media.jpg", needs: ["image"] },
  { id: 5, key: "text", name: "Text + Chobi Page", bn: "Lekha + CTA + card (tips)", thumb: "/demo/demo-text.jpg", needs: ["body", "cta", "image"] },
  { id: 6, key: "roundup", name: "Roundup Cover", bn: "Onek khobor ek sathe", thumb: "/demo/demo-news.jpg", needs: ["headline", "rows"] },
  { id: 7, key: "endcard", name: "End Card", bn: "Shesh slide — sudhu chobi bodlay", thumb: "/demo/demo-cover.jpg", needs: ["image", "headline"] },
  { id: 8, key: "textonly", name: "Sudhu Text Page", bn: "Sudhu lekha — kono chobi nai", thumb: "/demo/demo-text.jpg", needs: ["headline", "body"] },
  { id: 9, key: "reel", name: "Reel Frame", bn: "9:16 reel — post header + headline + clip", thumb: "/demo/demo-reel.jpg", needs: ["image", "image2", "headline"] },
  { id: 10, key: "cardreel", name: "Card Reel", bn: "9:16 reel — kalo frame e gol card + watermark", thumb: "/demo/demo-cardreel.jpg", needs: ["image"] },
  { id: 11, key: "videoband", name: "Video Band", bn: "Video carousel — upor e video, niche kalo band e headline", thumb: "/demo/demo-cover.jpg", needs: ["image", "headline"] },
  { id: 12, key: "tricksvideo", name: "Video Text", bn: "Upor e text, majhkhane lock kora video frame (chatgptricks style)", thumb: "/demo/demo-cover.jpg", needs: ["image", "headline"] },
  { id: 13, key: "evolvingx", name: "Evolving X Post", bn: "X post full slide — upor-niche khali jayga shoho (evolving.ai style)", thumb: "/demo/demo-evolvingx.jpg", needs: ["body"] },
  { id: 14, key: "promptslide", name: "Prompt Slide", bn: "Prompt card slide — label + headline + prompt.md box (godofprompt style)", thumb: "/demo/demo-promptslide.jpg", needs: ["body"] },
  { id: 15, key: "quotecard", name: "Quote Card", bn: "LinkedIn personal quote card — photo + nam + blue tick + boro lekha (Dan Koe style)", thumb: "/demo/demo-quotecard.jpg", needs: [] },
  { id: 16, key: "videocover", name: "Video Cover", bn: "Video/image cover slide — niche kalo fade + headline + badge logo (godofprompt style)", thumb: "/demo/demo-videocover.jpg", needs: ["image", "headline"] },
];

// Template 7's fixed end-card text (editable per slide, this is the default).
export const ENDCARD_HEADLINE = "*YOU WON'T* SEE THIS PAGE AGAIN. *FOLLOW* *BEFORE IT* DISAPPEARS FROM *YOUR FEED*";

export function endCardSlide() {
  const s = blankSlide(7);
  s.headline = ENDCARD_HEADLINE;
  s.image = "/demo/demo-cover.jpg";
  return s;
}

// Every value here reproduces the techskills spec exactly when untouched.
export function defaultStyle() {
  return {
    headlineSize: 0,        // 0 = auto-fit
    headlineWidth: 0,       // 0 = template default width; else % of canvas width, block centred
    lineHeight: 1.06,
    align: "",              // "" = template default (cover: left, news/roundup: center)
    headlineY: 0,           // px offset from template default
    headlineX: 0,           // px, manual horizontal shift (canvas drag)
    headlineColor: "#FFFFFF",
    shadowStrength: 65,     // headline text shadow, 0-100 (0 = off)
    subShow: false,         // subheadline on/off (default off — nothing changes until used)
    subSize: 0,             // 0 = auto (~48% of headline size)
    subColor: "#FFFFFF",
    subOpacity: 85,         // % — white at ~85% by default
    subCaps: true,
    letterSpacing: 0,       // px, headline
    uppercase: true,        // headline forced to ALL CAPS
    fontFamily: "Anton",    // Anton | Oswald | Archivo | Inter
    gradientHeight: 790,    // covers: px of bottom fade (from y=560)
    saturation: 1,
    contrast: 1,
    flipX: false,
    handleSize: 46,
    handleGap: 54,
    handleOffset: 0,
    swipeSize: 30,
    bodySize: 41,
    ctaShow: true,
    handle: HANDLE,
    reelName: "The Algorithm AI", // template 9 post-header page name
    reelMediaY: 0,          // template 9: media lane vertical offset px (0 = measured spot; X locked)
    handleShow: true,
    swipeShow: true,
    accentCustom: "",       // hex; overrides Nil/Holud when set
    bgColor: "#000000",     // inner-page background
    imgZoom: 1,
    imgX: 50,               // focal point %
    imgY: 50,
    imgOffX: 0,             // free pan offset px beyond the cover crop (finger drag)
    imgOffY: 0,
    brightness: 1,
    gradientOpacity: 1,     // covers only
    insetSize: 148,         // radius px
    insetPos: "bl",         // tl | tr | bl | br
    insetCX: null,          // free-drag centre (null = use insetPos preset)
    insetCY: null,
    insetRing: true,
    insetLayer: "top",      // top | behind (behind needs a subject cutout)
    cardScale: 1,
    wmShow: true,           // template 10 watermark (card bottom-centre)
    wmText: "RBZ",          // monogram text; wmImage (logo) replaces it when set
    wmImage: "",            // dataURL logo image for the watermark slot
    wmSize: 47,             // watermark mark height, px (measured EM mark ≈47)
    wmX: 0,                 // watermark offsets from its measured default spot
    wmY: 0,
    wmOpacity: 90,          // % — subtle by default
    endPhotoH: 46,          // template 7 only: photo height as % of canvas height (rest is black)
    // Empire Card geometry: measured 2026-12-10 from the original
    // @wearefounderrs cards (1080x1350 scale), calibrated by proof render.
    empirePhotoH: 1000,     // Template 12 Empire Card: photo band height px @1350 (rest is the black block). 790 -> 1000 on 2026-12-10: owner wants the black shadow lower by default (photo ~74%)
    empireFadeH: 290,       // Empire Card: black gradient fade height up into the photo
    empireShade: 100,       // Empire Card: gradient strength % (opacity at the black block)
    empireWmSize: 59,       // Empire Card: wordmark size px
    empireWmX: 0,           // Empire Card: wordmark offsets from (41, 38)
    empireWmY: 0,
    empireTopFadeH: 220,    // Empire Card: top shadow height px (behind the wordmark)
    empireTopShade: 55,     // Empire Card: top shadow strength %
    empireQuote: true,      // Empire Card: big “ mark on/off
    empireQuoteSize: 430,   // Empire Card: quote mark size px (Playfair “ sized so its ink width ≈ the measured 167px)
    empireQuoteX: 0,        // Empire Card: quote offsets from (41, 598 @1350)
    empireQuoteY: 0,
    empireQuoteColor: "#01BF61", // Empire Card: quote mark colour — the @wearefounderrs green, pixel-measured modal #01BF61 (owner order 2026-12-10: quote green, both glyphs)
    empireAttrSize: 37,     // Empire Card: attribution size px
    empireAttrX: 0,         // Empire Card: attribution offsets from (41, headline bottom + 20)
    empireAttrY: 0,
    cardRadius: 28,
    cardX: 0,               // media card position offset (canvas drag)
    cardY: 0,
    // Template 14 Prompt Slide (godofprompt style, owner order 2026-12-11)
    psNumShow: true,        // slide number (02/09) on/off
    psLabelShow: true,      // blue label (PROMPT 1/7 · ...) on/off
    psFooterShow: true,     // footer logo + name on/off
    psSaveShow: true,       // "Save this" on/off
    psGrain: true,          // background grain texture on/off
    psPromptSize: 0,        // prompt text size px (0 = auto; manual size still auto-shrinks to fit the card)
    // Template 15 Quote Card (Dan Koe style, owner order 2026-12-11)
    qcTextSize: 0,          // body text size px (0 = measured 69; manual size still auto-shrinks to fit)
    qcLineHeight: 1.26,     // body line spacing (measured pitch 87 @ 69px)
    qcTextY: 0,             // body vertical offset px from the measured top (365)
    qcBg: "",               // background ("" = locked #0B0F12)
    // Template 16 Video Cover (godofprompt cover, owner order 2026-12-13)
    vcNumShow: true,        // slide number (01/09) on/off
    vcAccentShow: true,     // accent line ("Steal the skill →") on/off
    vcHandleShow: true,     // footer handle on/off
    vcSwipeShow: true,      // footer SWIPE on/off
    vcBadgeShow: true,      // logo badge on the video on/off
    vcBadgeColor: "#4D8DFF",// badge background (Algorithm Blue; theirs was Claude orange)
    vcBadgeSize: 120,       // badge square size px (measured ~120)
    vcBadgeY: 470,          // badge top y px (measured ~470)
    vcAccentSize: 50,       // accent line size px (measured ~50)
    vcGradientH: 200,       // fade height px (measured: fade 750 -> solid black 950)
    vcGradientStrength: 100,// fade strength % (opacity of the black at the bottom)
  };
}

export function styleOf(slide) {
  return { ...defaultStyle(), ...((slide && slide.style) || {}) };
}

export function blankSlide(tplId = 1) {
  const slide = {
    template: tplId,
    image: "",
    image2: "",
    mediaType: "image",
    mediaType2: "image",
    videoLoop: true,
    headline: "",
    subheadline: "",
    xName: "",              // Template 12 X Card preset: post author name
    xName2: "",             // Template 12 Double Card preset: card 2 author
    xHandle2: "",
    bodyText2: "",          // card 2 post text (bodyText is card 1's)
    image3: "",             // card 2 avatar
    mediaType3: "image",
    image4: "",             // card 2 media
    mediaType4: "image",
    xHandle: "",            // Template 12 X Card preset: post author @handle
    xTime: "", xViews: "", xReplies: "", xReposts: "", xLikes: "", xBookmarks: "", // X Card footer
    empireWordmark: "",     // Template 12 Empire Card preset: wordmark text ("" = "empire.")
    attribution: "",        // Template 12 Empire Card preset: line under the headline
    psNum: "",              // Template 14 Prompt Slide: slide number ("02/09")
    psLabel: "",            // Template 14: blue label ("PROMPT 1/7 · THE STORY")
    psCardLabel: "",        // Template 14: card label ("prompt.md")
    psFooterName: "",       // Template 14: footer name ("The Algorithm AI · ")
    psFooterAccent: "",     // Template 14: footer accent text ("more in the newsletter")
    psSave: "",             // Template 14: save text ("Save this")
    qcBio: "",              // Template 15 Quote Card: optional bio line ("" = hidden; never invented)
    vcNum: "",              // Template 16 Video Cover: slide number ("01/09")
    vcAccent: "",           // Template 16: accent line ("Steal the skill →")
    vcHandle: "",           // Template 16: footer handle ("@thealgorithm.ai")
    vcSwipe: "",            // Template 16: footer swipe text ("SWIPE →")
    vcBadgeText: "",        // Template 16: badge glyph text ("" = drawn asterisk mark; image2 logo replaces both)
    bodyText: "",
    ctaText: "",
    rows: ["", "", ""],
    rowImages: ["", "", ""],
    elements: [],           // free elements created by duplicating (see render.js drawFree)
    cutout: "",             // subject cutout dataURL for the inset "behind" layer
    cutoutKey: "",          // mediaKey of the cover photo the cutout belongs to
    style: defaultStyle(),
  };
  // Reel Frame defaults are MEASURED from real @techskills reels:
  // headline line pitch ≈ 63–67px at 55px type → lineHeight 1.15.
  if (Number(tplId) === 9) slide.style.lineHeight = 1.15;
  // Card Reel: corner radius MEASURED from real @energisemotiv reels ≈100px
  // (the shared cardRadius default of 28 belongs to the carousel cards).
  if (Number(tplId) === 10) slide.style.cardRadius = 100;
  // Video Band: the video takes the top ~68% (the End Card's 46% photo
  // split is for a still + huge headline; a video needs the tall band).
  if (Number(tplId) === 11) slide.style.endPhotoH = 68;
  if (Number(tplId) === 12) { slide.style.headlineSize = 50; slide.style.lineHeight = 1.05; slide.style.bgColor = "#0B0F12"; }
  if (Number(tplId) === 13) { slide.style.bgColor = "#0B0F12"; }
  // Prompt Slide: measured godofprompt grey bg + Algorithm Blue accent
  // (their gold swapped for brand blue, owner-approved sample 2026-12-11).
  if (Number(tplId) === 14) {
    slide.style.bgColor = "#333333";
    slide.style.accentCustom = "#4D8DFF";
    slide.style.headlineSize = 66;
    slide.psNum = "02/09";
    slide.psLabel = "PROMPT 1/7 · THE STORY";
    slide.psCardLabel = "prompt.md";
    slide.psFooterName = "The Algorithm AI · ";
    slide.psFooterAccent = "more in the newsletter";
    slide.psSave = "Save this";
  }
  // Quote Card: Sujon's own header, locked background, no tagline ever.
  if (Number(tplId) === 15) {
    slide.style.bgColor = "#0B0F12";
    slide.xName = "Md Sujon Islam";
    slide.xHandle = "@sujonnext";
    slide.image2 = "/demo/quotecard-avatar.jpg";
  }
  // Video Cover: measured godofprompt cover anatomy, Sujon's username +
  // Algorithm Blue swapped in for their handle/gold/Claude-orange.
  if (Number(tplId) === 16) {
    slide.style.bgColor = "#000000";
    slide.style.accentCustom = "#4D8DFF";
    slide.style.headlineSize = 54;
    slide.style.lineHeight = 1.18;
    slide.style.uppercase = false;
    slide.style.fontFamily = "Inter";
    slide.vcNum = "01/09";
    slide.vcAccent = "Steal the skill →";
    slide.vcHandle = "@thealgorithm.ai";
    slide.vcSwipe = "SWIPE →";
  }
  return slide;
}

export function demoSlides() {
  const base = blankSlide(1);
  return [
    { ...base, template: 1, image: "/demo/demo-cover.jpg", headline: "ANTHROPIC JUST PUT A *SPEED LIMIT* ON ITS OWN AI" },
    { ...base, template: 3, image: "/demo/demo-news.jpg", headline: "100+ ENGINEERS MOVED FROM BUILDING AI TO *GUARDING IT*" },
    { ...base, template: 4, image: "/demo/demo-media.jpg" },
    {
      ...base,
      template: 5,
      image: "/demo/demo-text.jpg",
      bodyText: "Anthropic moved more than 100 of its best engineers off the frontier team.\n\nTheir new job is not building stronger AI.\n\nIt is guarding it.",
      ctaText: 'Follow & comment "BRAKE" if this was the smart move.',
    },
  ];
}
