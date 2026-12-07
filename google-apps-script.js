/**
 * Google Apps Script Web App – Dynamická fotogalerie pro web Střediska Rotunda HK
 *
 * Jak skript funguje:
 * - Projde zadanou hlavní složku na Google Disku (ROOT_FOLDER_ID).
 * - Každou podsložku bere jako jedno fotoalbum (seřazené od nejnovějšího).
 * - Vrátí JSON ve formátu:
 *   {
 *     "albums": [
 *       {
 *         "name": "Název alba",
 *         "date": "15. 7. 2026",
 *         "photos": [
 *           { "url": "...", "thumb": "...", "title": "..." }
 *         ]
 *       }
 *     ]
 *   }
 *
 * Poznámka ke CORS a Google Apps Scriptu:
 * Když je Web App nasazen s přístupem "Kdokoli" (Anyone), Google Apps Script
 * u JSON odpovědi z ContentService automaticky přesměruje (302) na
 * script.googleusercontent.com a připojí hlavičku Access-Control-Allow-Origin: *,
 * takže prohlížeč může data bezpečně načíst přes fetch() přímo z GitHub Pages.
 */

// 1. Zde vložte ID hlavní složky na Google Disku (část URL za /folders/)
// Hlavní složka musí být sdílená jako "Kdokoli s odkazem může zobrazit".
const ROOT_FOLDER_ID = "SEM_VLOZTE_ID_HLAVNI_SLOZKY";

// Volitelné limity a mezipaměť
const MAX_ALBUMS = 30;
const MAX_PHOTOS_PER_ALBUM = 120;
const CACHE_TTL_SECONDS = 600; // 10 minut (lze obejít parametrem ?nocache=1)

const ALLOWED_MIME_TYPES = {
  "image/jpeg": true,
  "image/png": true,
  "image/webp": true,
  "image/gif": true,
};

/**
 * Vstupní bod pro HTTP GET požadavky z prohlížeče (fetch).
 */
function doGet(e) {
  try {
    if (!ROOT_FOLDER_ID || ROOT_FOLDER_ID === "SEM_VLOZTE_ID_HLAVNI_SLOZKY") {
      return createJsonResponse({
        error: "Není nastaveno ROOT_FOLDER_ID ve skriptu google-apps-script.js.",
        albums: [],
      });
    }

    const skipCache = e && e.parameter && e.parameter.nocache === "1";
    const cache = CacheService.getScriptCache();
    const cacheKey = "rotunda_gallery_v1_" + ROOT_FOLDER_ID;

    if (!skipCache) {
      const cached = cache.get(cacheKey);
      if (cached) {
        return createRawJsonResponse(cached);
      }
    }

    const payload = buildGalleryPayload();
    const jsonString = JSON.stringify(payload);

    // CacheService má limit ~100 KB na jeden klíč
    if (jsonString.length < 95000) {
      cache.put(cacheKey, jsonString, CACHE_TTL_SECONDS);
    }

    return createRawJsonResponse(jsonString);
  } catch (err) {
    return createJsonResponse({
      error: "Chyba při čtení složky na Google Disku: " + err.message,
      albums: [],
    });
  }
}

/**
 * Projede podsložky v ROOT_FOLDER_ID a sestaví seznam alb.
 */
function buildGalleryPayload() {
  const rootFolder = DriveApp.getFolderById(ROOT_FOLDER_ID);
  const subFolders = rootFolder.getFolders();
  const rawAlbums = [];

  while (subFolders.hasNext()) {
    const folder = subFolders.next();
    if (folder.isTrashed()) continue;

    const parsed = parseAlbumFolderName(folder.getName(), folder.getLastUpdated());
    const photos = collectPhotosFromFolder(folder);

    if (photos.length === 0) continue;

    rawAlbums.push({
      name: parsed.displayName,
      date: parsed.displayDate,
      sortKey: parsed.sortKey,
      rawName: folder.getName(),
      photos: photos,
    });
  }

  // Seřadit od nejnovějšího (podle data v názvu nebo data úpravy složky)
  rawAlbums.sort(function (a, b) {
    if (b.sortKey !== a.sortKey) {
      return b.sortKey - a.sortKey;
    }
    return b.rawName.localeCompare(a.rawName, "cs");
  });

  const albums = rawAlbums.slice(0, MAX_ALBUMS).map(function (album) {
    return {
      name: album.name,
      date: album.date,
      photos: album.photos,
    };
  });

  return {
    updatedAt: new Date().toISOString(),
    albums: albums,
  };
}

/**
 * Načte obrázky ze složky alba a vytvoří přímé URL pro <img> tagy.
 * Používáme endpoint drive.google.com/thumbnail?id=...&sz=w..., který
 * spolehlivě funguje v moderních prohlížečích pro veřejné složky bez omezení cookies.
 */
function collectPhotosFromFolder(folder) {
  const files = folder.getFiles();
  const photos = [];

  while (files.hasNext() && photos.length < MAX_PHOTOS_PER_ALBUM) {
    const file = files.next();
    if (file.isTrashed()) continue;

    const mime = file.getMimeType();
    if (!ALLOWED_MIME_TYPES[mime]) continue;

    const fileId = file.getId();
    const rawFileName = file.getName();

    photos.push({
      url: "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w1920",
      thumb: "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w600",
      title: formatPhotoTitle(rawFileName),
      _sortName: rawFileName,
    });
  }

  // Seřadit fotky v albu vzestupně podle názvu souboru
  photos.sort(function (a, b) {
    return a._sortName.localeCompare(b._sortName, "cs", { numeric: true });
  });

  return photos.map(function (p) {
    return {
      url: p.url,
      thumb: p.thumb,
      title: p.title,
    };
  });
}

/**
 * Rozpozná volitelný prefix s datem v názvu složky, např.:
 * - "2026-07-15 Letní tábor Kačerov" -> name: "Letní tábor Kačerov", date: "15. 7. 2026"
 * - "2026-07 Letní tábor"            -> name: "Letní tábor", date: "7 / 2026"
 * - "2026 Výprava Josefov"           -> name: "Výprava Josefov", date: "2026"
 * Pokud složka nezačíná datem, použije se datum poslední úpravy složky.
 */
function parseAlbumFolderName(folderName, fallbackDate) {
  const trimmed = String(folderName || "").trim();

  // YYYY-MM-DD nebo YYYY_MM_DD
  let m = trimmed.match(/^(\d{4})[-_.](\d{1,2})[-_.](\d{1,2})[\s_-]+(.+)$/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    return {
      displayName: m[4].trim(),
      displayDate: d + ". " + mo + ". " + y,
      sortKey: new Date(y, mo - 1, d).getTime(),
    };
  }

  // YYYY-MM nebo YYYY_MM
  m = trimmed.match(/^(\d{4})[-_.](\d{1,2})[\s_-]+(.+)$/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    return {
      displayName: m[3].trim(),
      displayDate: mo + " / " + y,
      sortKey: new Date(y, mo - 1, 1).getTime(),
    };
  }

  // YYYY na začátku
  m = trimmed.match(/^(\d{4})[\s_-]+(.+)$/);
  if (m) {
    const y = Number(m[1]);
    return {
      displayName: m[2].trim(),
      displayDate: String(y),
      sortKey: new Date(y, 0, 1).getTime(),
    };
  }

  const dt = fallbackDate instanceof Date ? fallbackDate : new Date();
  return {
    displayName: trimmed,
    displayDate: dt.getDate() + ". " + (dt.getMonth() + 1) + ". " + dt.getFullYear(),
    sortKey: dt.getTime(),
  };
}

/**
 * Odstraní příponu souboru a nahradí podtržítka mezerami.
 * U technických názvů z fotoaparátu (IMG_1234, DSC00123...) vrátí prázdný popisek.
 */
function formatPhotoTitle(fileName) {
  const withoutExt = String(fileName || "").replace(/\.[^.]+$/, "").trim();
  if (/^(IMG|DSC|PXL|DCIM|MVIMG|VID|WA|PHOTO|PANO|Screenshot)[-_ ]?\d+/i.test(withoutExt)) {
    return "";
  }
  return withoutExt.replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
}

function createJsonResponse(obj) {
  return createRawJsonResponse(JSON.stringify(obj));
}

function createRawJsonResponse(jsonString) {
  return ContentService
    .createTextOutput(jsonString)
    .setMimeType(ContentService.MimeType.JSON);
}
