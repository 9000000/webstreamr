<div align="center">

<img src="https://emojiapi.dev/api/v1/spider_web/256.png" width="96" alt="WebStreamr logo">

# WebStreamr

**Stremio & Nuvio add-on that provides HTTP streams from streaming websites.**

[![Version](https://img.shields.io/github/package-json/v/hjelev/webstreamr?color=10b981&label=version)](https://github.com/hjelev/webstreamr/blob/main/package.json)
[![Tests](https://github.com/hjelev/webstreamr/actions/workflows/tests.yml/badge.svg)](https://github.com/hjelev/webstreamr/actions/workflows/tests.yml)
[![License](https://img.shields.io/github/license/hjelev/webstreamr?color=047857)](LICENSE.txt)
[![Upstream](https://img.shields.io/badge/fork%20of-webstreamr%2Fwebstreamr-555)](https://github.com/webstreamr/webstreamr)

</div>

---

> [!TIP]
> HTTP streams have limitations. For the best experience, use a Debrid service with WebStreamr as fallback.
> [TorBox](https://torbox.app/subscription?referral=3c97fcae-1f83-45c3-95e1-f7880bb18294) is working very well.

## Contents

- [Features](#features)
- [Quick start](#quick-start)
- [Install page](#install-page)
- [Supported languages & sources](#supported-languages--sources)
- [What's new in this fork](#whats-new-in-this-fork)
- [Self-hosting](#self-hosting)
- [How caching works](#how-caching-works)
- [Environment variables](#environment-variables)
- [MediaFlow Proxy](#mediaflow-proxy)
- [Known issues / limitations](#known-issues--limitations)

## Features

- 🎬 Movies and series, looked up by IMDb or TMDB id
- 🌍 17 languages from 40 sources, plus a multi-language group
- 🧩 37 file hoster extractors, each one can be switched off per user
- 📺 Works in **Stremio** and **Nuvio**
- 🎚️ Per-user options: languages, excluded resolutions, disabled extractors, error display, external URLs
- 🛡️ Optional [MediaFlow Proxy](#mediaflow-proxy) for IP-locked hosters and [FlareSolverr](#flaresolverr_endpoint) for Cloudflare-protected sites
- ⚡ Response cache: a title watched in the last hour is answered instantly, without checking the sources again
- ⏱️ Optional response deadline: answer quickly with what is ready, let slow sources finish in the background
- 💾 Persistent SQLite caches that survive restarts

## Quick start

Build the image straight from this fork and run it:

```shell
docker build -t webstreamr https://github.com/hjelev/webstreamr.git#main
docker run -d --name webstreamr -p 51546:51546 \
  -e TMDB_ACCESS_TOKEN="YOUR_TOKEN" \
  -v /tmp:/tmp \
  webstreamr
```

Open `http://<your-host>:51546/configure`, pick your languages and install. To update, run both commands again after `docker rm -f webstreamr`. For FlareSolverr and easier updates, use the [Docker Compose setup](#docker-compose).

## Install page

Open `/configure` on your instance, pick your languages and options, then:

- **Stremio:** click **Install in Stremio**.
- **Nuvio:** click **Copy manifest URL** and paste it into the app's add-ons settings.

The page works on desktop and mobile.

<p align="center">
  <img src="docs/install-page-desktop.png" width="72%" alt="Install page on desktop">
  &nbsp;
  <img src="docs/install-page-mobile.png" width="24%" alt="Install page on mobile">
</p>

## Supported languages & sources

| Language | Sources |
| --- | --- |
| 🌐 Multi | 4KHDHub, AllMovieLand, AnimeSalt, AniZone, Filmi2k, Filmi9, Filmifen, Filmizip, HDHub4u, HiAnime, MoviesDrive, RgShows, Vidlink, Vidnest, Vidrock, VidSrc, VixSrc |
| 🇦🇱 Albanian | Kokoshka |
| 🇸🇦 Arabic | MyCima |
| 🇮🇳 Bengali | AllMovieLand |
| 🇧🇬 Bulgarian | Filmi2k |
| 🇫🇷 French | Frembed, FrenchCloud, Movix |
| 🇩🇪 German | Einschalten, Filmpalast, KinoGer, KinoKing, MegaKino, MeineCloud, Movie2k, StreamKiste |
| 🇮🇳 Gujarati | HDHub4u |
| 🇮🇳 Hindi | 4KHDHub, AllMovieLand, AnimeSalt, HDHub4u, MalluMV, MoviesDrive, TamilYogi |
| 🇮🇹 Italian | Eurostreaming, MostraGuarda, VixSrc |
| 🇮🇳 Kannada | MalluMV |
| 🇮🇳 Malayalam | HDHub4u, MalluMV |
| 🇮🇳 Punjabi | HDHub4u |
| 🇪🇸 Spanish (Castilian) | CineHDPlus, Cuevana, Embed69, HomeCine, VerHdLink |
| 🇲🇽 Spanish (Latin American) | CineHDPlus, Cuevana, Embed69, HomeCine, VerHdLink |
| 🇮🇳 Tamil | 4KHDHub, AllMovieLand, AnimeSalt, HDHub4u, MalluMV, MoviesDrive, TamilYogi |
| 🇮🇳 Telugu | 4KHDHub, AllMovieLand, AnimeSalt, HDHub4u, MalluMV, MoviesDrive |
| 🇹🇷 Turkish | FullHDFilmizlesene |

<details>
<summary><strong>Extractors (file hosters)</strong></summary>

AbStream, AllMovieLand, AniZone, DoodStream, Dropload, Fastream, FileLions, FileMoon, FirePlayer, Fsst, HubCloud, HubDrive, KinoGer, LuluStream, MegaPlay, Mixdrop, MyCima, PixelDrain, RapidVid, RgShows, SaveFiles, StreamEmbed, Streamtape, StreamWish, SuperVideo, Uqload, Vidara, Vidlink, Vidmoly, Vidnest, Vidora, Vidrock, Vidsonic, VidSrc, VixSrc, VOE, YouTube

</details>

Sources that are offline or behind a hard Cloudflare block can be turned off with [`DISABLED_SOURCES`](#disabled_sources).

## What's new in this fork

This fork is based on [webstreamr/webstreamr](https://github.com/webstreamr/webstreamr) and adds:

| Change | Details |
| --- | --- |
| **Modern install page** | Responsive two-column layout on desktop, single column with a sticky install bar on mobile. Language cards, toggle switches, resolution and extractor chips, and a copy-manifest-URL button. |
| **Response cache** | Complete stream responses are cached for 1 hour per title and config, so repeated requests skip the sources entirely. See [How caching works](#how-caching-works). |
| **Nuvio support** | The install page explains how to add the add-on to Nuvio. |
| **`STREAM_RESOLVE_TIMEOUT`** | Answer stream requests after a deadline. Slow sources keep running in the background and their results appear on the next request. |
| **`FLARESOLVERR_TIMEOUT`** | Configurable FlareSolverr timeout for slow hardware such as a Raspberry Pi. |
| **Fewer dead links** | HubCloud links pointing to deleted pixeldrain files are filtered out. |
| **Reliable lazy extraction** | `/extract` links carry a label, so a stream is still found when re-extraction returns fewer results. Returns 404 instead of redirecting to `undefined`. |
| **More German sources** | KinoKing (kinoking.cc) and Movie2k (movie2k.cx), for movies and series. |
| **AnimeSalt** | Anime and cartoon source (animesalt.cx) for movies and series. Its FirePlayer streams carry Hindi, Tamil, Telugu, English and Japanese audio tracks in one HLS stream, up to 1080p. |
| **TamilYogi** | Tamil and Tamil-dubbed source (tamilyogi.futbol) for movies and series. Movies are matched by the TMDB ID on the page; streams play through the Vidara, Vidmoly and FileLions (earnvids) extractors. |
| **AllMovieLand** | Indian source (allmovieland.art) for movies and series, matched by IMDb ID. Every audio language (Hindi, English, Tamil, Telugu, ...) is its own HLS stream. Its stream tokens are bound to the requesting IP, so they are relayed through the add-on. |
| **MalluMV** | Malayalam, Tamil, Telugu, Kannada and Hindi movies (mallumv.study), matched by title and year. Files play from PixelDrain directly or through HubCloud. Series are skipped, the site only offers whole seasons as one file. |
| **HubCloud `/video/` links** | HubCloud pages in the newer `/video/` format are extracted too, and "4K" in a file name counts as 2160p. |
| **MyCima** | Arabic source (mycima.house) for movies and series, matched by title, year, season and episode. MyCima's own player serves plain MP4 files that play without MediaFlow Proxy; FileMoon, VidHide and Mixdrop embeds are passed on for MFP users. Most titles keep their original audio with burned-in Arabic subtitles, so stream titles say "Arabic subs" or "Arabic dub". |
| **FullHDFilmizlesene** | Turkish movie source (fullhdfilmizlesene.now), matched by original title and year. Streams come from RapidVid as 1080p HLS, usually with Turkish and original audio tracks. |
| **Vidlink** | Multi-language fallback source (vidlink.pro) for movies and series by TMDB ID, like Vidnest. The TMDB ID is sealed with XSalsa20-Poly1305 the way the site's own player does it, implemented locally without a third-party service. Its MP4 files play directly. |
| **Vidnest** | Multi-language fallback source (vidnest.fun) for movies and series by TMDB ID, like Vidrock. Its API responses are AES-GCM encrypted and decrypted locally, without a third-party service. HLS streams are relayed through the add-on; the relay now also labels fragmented-MP4 segments disguised as images as video. |
| **AniZone** | Anime source (anizone.to) for movies and series. TMDB/IMDb IDs are mapped to AniList/MyAnimeList entries (via arm.haglund.dev and AniList), so TMDB seasons that hold several anime seasons are split correctly, e.g. Frieren S01E29 is episode 1 of the second season. Streams are 1080p multi-audio HLS (Japanese plus dubs such as English, German, French, Spanish, Portuguese, Hindi, Tamil). The softsub languages AniZone offers are listed in the stream title; they are separate .ass files on the site and are not passed on to Stremio yet. |
| **HiAnime** | Anime source using HiAnime's MegaPlay player (megaplay.buzz), keyed by AniList ID through the same TMDB/IMDb mapping as AniZone. Each episode comes as Japanese audio with subtitles and as English dub, 1080p HLS through the add-on relay. Subtitles (VTT, up to nine languages) are passed on to Stremio through the relay, which now also serves subtitle files that need a Referer. |
| **Vidmoly** | Extractor for vidmoly embeds, which play directly as HLS without MediaFlow Proxy. |
| **Updated domains** | Moved domains for Cuevana, 4KHDHub, Frembed, HDHub4u, StreamKiste, Kokoshka and Movix. |

## Self-hosting

### Docker Compose

Builds the image from this repository and runs FlareSolverr next to it:

```yaml
name: webstreamr
services:
  webstreamr:
    build: https://github.com/hjelev/webstreamr.git#main
    image: webstreamr:latest
    pull_policy: build
    container_name: webstreamr
    restart: unless-stopped
    ports:
      - 51546:51546
    environment:
      - TMDB_ACCESS_TOKEN=YOUR_TOKEN
      - FLARESOLVERR_ENDPOINT=http://flaresolverr:8191
      - FLARESOLVERR_TIMEOUT=45000
      - STREAM_RESOLVE_TIMEOUT=6000
      - STREAM_CACHE_TTL=3600000
    volumes:
      - /tmp:/tmp
    depends_on:
      - flaresolverr

  flaresolverr:
    image: ghcr.io/flaresolverr/flaresolverr:latest
    container_name: flaresolverr
    restart: unless-stopped
```

Update to the latest version with:

```shell
docker compose up -d --build
```

Then open `http://<your-host>:51546/configure`.

## How caching works

Every stream request passes through several cache layers. The first one that has a fresh answer wins:

| Layer | Lifetime | What it stores |
| --- | --- | --- |
| **Response** | 1 h ([`STREAM_CACHE_TTL`](#stream_cache_ttl)) | The complete stream list for a title and user config. A hit returns immediately, no sources or hosters are contacted. |
| **Source** | 12 h | The hoster links each source found for a title. |
| **Extractor** | 15 min – 3 days, per hoster | The playable URLs extracted from a hoster link. |
| **Lazy extract** | 1 month | Hoster metadata used to build `/extract` links that resolve the real URL only when you press play. |

How the response cache stays safe:

- **No expired links.** An entry never lives longer than the shortest-lived URL it contains, so it can expire before the hour is up.
- **Only complete answers.** Responses with a failed source, or cut short by [`STREAM_RESOLVE_TIMEOUT`](#stream_resolve_timeout), are not cached. The slow sources still fill the lower layers in the background, so the next request is complete and gets cached.
- **Per config.** Users with different languages or options get separate entries.

All layers are stored in memory and in SQLite files under [`CACHE_DIR`](#cache_dir). Hit and miss counters are available at `/stats`.

## Environment variables

| Variable | Default | Description |
| --- | --- | --- |
| [`TMDB_ACCESS_TOKEN`](#tmdb_access_token) | — | **Required.** TMDB API Read Access Token. |
| [`CACHE_DIR`](#cache_dir) | OS tmp dir | Directory for persistent SQLite caches. |
| [`CACHE_FILES_DELETE_ON_START`](#cache_files_delete_on_start) | — | Delete all cache files when the server starts. |
| [`CONFIGURATION_DESCRIPTION`](#configuration_description) | — | Custom HTML shown on the install page. |
| [`DISABLED_EXTRACTORS`](#disabled_extractors) | — | Comma-separated extractors to disable. |
| [`DISABLED_SOURCES`](#disabled_sources) | — | Comma-separated sources to disable. |
| [`FLARESOLVERR_ENDPOINT`](#flaresolverr_endpoint) | — | FlareSolverr URL for Cloudflare-protected sites. |
| [`FLARESOLVERR_TIMEOUT`](#flaresolverr_timeout) | `15000` | Milliseconds FlareSolverr may take per challenge. |
| [`HLS_PROXY_URL`](#hls_proxy_url) | add-on address | Separate public address for the HLS relay. |
| [`HLS_PROXY_SECRET`](#hls_proxy_secret) | generated | Key signing relay links. |
| [`STREAM_CACHE_TTL`](#stream_cache_ttl) | `3600000` (1 h) | Maximum lifetime of cached stream responses. `0` disables. |
| [`STREAM_RESOLVE_TIMEOUT`](#stream_resolve_timeout) | disabled | Milliseconds after which stream requests are answered. |
| [`MANIFEST_ID`](#manifest_id) | `webstreamr` | Add-on manifest ID. |
| [`MANIFEST_NAME`](#manifest_name) | `WebStreamr` | Add-on manifest name. |
| [`PORT`](#port) | `51546` | Port of the web server. |
| [`PROXY_CONFIG`](#proxy_config) | — | Per-domain HTTP / SOCKS proxies. |

#### `TMDB_ACCESS_TOKEN`

**Required.** TMDB access token used to get information like title and year. Use the [API Read Access Token](https://www.themoviedb.org/settings/api).

#### `CACHE_DIR`

Directory for persistent caches using SQLite files. Default: OS tmp dir.

#### `CACHE_FILES_DELETE_ON_START`

If set, all `webstreamr*` cache files in `CACHE_DIR` are deleted when the server starts. Useful after changing domains or proxies.

#### `CONFIGURATION_DESCRIPTION`

Customizes the description shown on the install page. HTML is allowed.

#### `DISABLED_EXTRACTORS`

Comma-separated list of extractors to disable. E.g. `doodstream,vidsrc`

#### `DISABLED_SOURCES`

Comma-separated list of sources to disable. E.g. `frembed,vidsrc`

#### `FLARESOLVERR_ENDPOINT`

If domains show Cloudflare challenges, FlareSolverr can be used to work around them. E.g. `http://flaresolverr:8191`.
Proxy configuration is passed through and only a single session is used to save resources. Byparr is not supported.

#### `FLARESOLVERR_TIMEOUT`

Milliseconds FlareSolverr may take to solve a challenge. Default: `15000`. Raise it on slow hardware, e.g. `30000`–`45000` on a Raspberry Pi.

#### `HLS_PROXY_URL`

Some hosters (e.g. Vidrock) are relayed through the add-on, because players on Android/TV cannot play them directly. By default relay links use the address the add-on was reached at. Set this to serve them from another address, e.g. `https://relay.example.com` when the add-on itself sits behind a CDN which should not carry video traffic. The address must forward `/hls/` to this add-on.

#### `HLS_PROXY_SECRET`

Key signing relay links, so the relay cannot be used as an open proxy. Default: random, persisted in `CACHE_DIR`.

#### `STREAM_CACHE_TTL`

Maximum milliseconds a complete stream response is cached per title and user config. Within that time, requests for the same title are answered from the cache without contacting any source. The lifetime is shortened automatically to the shortest-lived URL in the response. Default: `3600000` (1 hour). `0` disables the response cache.

#### `STREAM_RESOLVE_TIMEOUT`

Milliseconds after which stream requests are answered with the results that are ready. Slower sources keep running in the background and fill the cache, so their results show up on the next request. Disabled by default. E.g. `6000`.

#### `MANIFEST_ID`

Add-on manifest ID. Default: `webstreamr`

#### `MANIFEST_NAME`

Add-on manifest name. Default: `WebStreamr`

#### `PORT`

Port of the node web server. Default: `51546`

#### `PROXY_CONFIG`

Proxies to use per domain. Supports minimatch. E.g. `example.com:http://USERNAME:PASSWORD@IP:PORT,*:socks5://172.17.0.1:1080` uses an HTTP proxy for example.com and a SOCKS5 proxy for all other domains.

Some hosters are picky about IPs. A residential IP works best.
Otherwise use a VPN / proxy like Cloudflare WARP.

## MediaFlow Proxy

[MediaFlow Proxy](https://github.com/mhdzumair/mediaflow-proxy/) can be added on the install page to unlock more file hosters. Whether it finds more streams depends on the language and source.

It is needed because some hosters IP-lock streams, and the add-on does not run on the device that plays the video.

These hosters only work with MediaFlow Proxy:

`DoodStream` · `Fastream` · `FileLions` · `FileMoon` · `LuluStream` · `Mixdrop` · `Streamtape` · `Uqload` · `VOE`

MediaFlow Proxy can be self-hosted or bought as a bundle from [ElfHosted](https://docs.elfhosted.com/app/mediaflow-proxy/).

## Known issues / limitations

- PixelServer / pixeldrain has a daily limit of 6 GB per IP: https://pixeldrain.dev
- Dropload and SuperVideo do not work on Android, because Stremio does not send the `Referer` header correctly for HLS playlists: [stremio-bugs#2389](https://github.com/Stremio/stremio-bugs/issues/2389), maybe [#1579](https://github.com/Stremio/stremio-bugs/issues/1579)
- MediaFlow Proxy has to be used inefficiently, because Stremio on Android and its players cannot handle HLS playlists with redirects: [stremio-bugs#1574](https://github.com/Stremio/stremio-bugs/issues/1574)
- FlareSolverr cookies cannot be reused, most likely because Cloudflare uses TLS fingerprinting. FlareSolverr keeps one session per host, so it stays fast.
- VidSrc works but rate limits heavily, so it is only queried as fallback when nothing else is found.
- RgShows detects shared usage and blocks IPs, so it only works on private instances.

## Credits

WebStreamr is created and maintained upstream at [webstreamr/webstreamr](https://github.com/webstreamr/webstreamr). This fork builds on that work. Licensed under the [MIT License](LICENSE.txt).
