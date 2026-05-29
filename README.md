# Serversort – Blueprint Addon for Pterodactyl Panel

Server-side sorting for the Pterodactyl server list.  
Sort by **name, status, node, CPU limit, RAM limit, disk limit, or allocation** — directly from the database.

---

## Features

- **7 sort columns:** Name · Status · Node · CPU limit · RAM limit · Disk limit · Allocation
- **Ascending / descending** toggle per column
- **Persistent preference** – the chosen sort is saved to the user's session
- **Pagination** – configurable page size (10 / 25 / 50)
- **Silent refresh** button – reloads the list without a full spinner
- Built as a **Blueprint addon** – no core file patching needed

---

## Requirements

| Dependency | Version |
|---|---|
| Pterodactyl Panel | 1.11+ |
| Blueprint Framework | beta-2026-01+ |
| PHP | 8.1+ |
| Node / Yarn | (same as panel) |

---

## Installation

### 1. Install Blueprint

Follow the [Blueprint installation guide](https://blueprint.zip/guides).

### 2. Install the addon

Copy `serversort.blueprint` (packaged zip) to your panel root, then run:

```bash
blueprint -install serversort
```

Blueprint will automatically:
- Register the PHP controller and routes under `/api/client/extensions/serversort/`
- Inject the React component into the server list page
- Copy public CSS assets

### 3. Rebuild the frontend

```bash
cd /var/www/pterodactyl
yarn build:production
```

### 4. Flush cache

```bash
php artisan optimize:clear
php artisan config:cache
```

---

## Uninstall

```bash
blueprint -remove serversort
```

---

## Repository Layout

```
serversort-addon/
├── conf.yml                        # Blueprint addon manifest
├── routes/
│   └── web.php                     # API routes (injected by Blueprint)
├── client/
│   ├── controller.php              # ServersortController (PHP/Laravel)
│   └── wrapper.blade.php           # Client-side head injection (CSS link)
├── components/
│   ├── Components.yml              # Blueprint React injection config
│   └── ServerSortWrapper.tsx       # Main React/TypeScript component
└── public/
    └── css/
        └── serversort.css          # Addon stylesheet
```

---

## API Endpoints

All endpoints require the `auth:sanctum` middleware (standard Pterodactyl client auth).

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/client/extensions/serversort/preference` | Get saved sort preference |
| `POST` | `/api/client/extensions/serversort/preference` | Save sort preference to session |
| `GET` | `/api/client/extensions/serversort/servers` | Sorted + paginated server list |

### Query parameters for `/servers`

| Param | Default | Values |
|---|---|---|
| `sort` | `name` | `name` · `status` · `cpu` · `memory` · `disk` · `node` · `allocation` |
| `direction` | `asc` | `asc` · `desc` |
| `page` | `1` | integer |
| `per_page` | `25` | `5`–`50` |

---

## How It Works

1. **Mount**: `ServerSortWrapper.tsx` replaces/wraps the default server list component via Blueprint's component injection system.
2. **Preference load**: On mount the component calls `GET /preference` to restore the user's last sort choice.
3. **Fetch**: `GET /servers?sort=…&direction=…&page=…` is called whenever a column button is clicked or the page changes.
4. **Backend sort**: `ServersortController::getSortedServers()` builds a Laravel query with a `LEFT JOIN` on `nodes` and `allocations`, applies `ORDER BY`, and returns a paginated JSON response.
5. **Render**: The sorted server data is passed to Pterodactyl's existing `<ServerRow>` component so the UI stays consistent.

---

## Customisation

- Add more sort columns by extending the `$allowedSorts` / `$resourceSorts` arrays in `controller.php` and adding entries to the `SORT_COLUMNS` array in `ServerSortWrapper.tsx`.
- Change the default `per_page` or available options in the `<PerPageSelect>` inside the TSX file.
- Tweak colours and spacing via `public/css/serversort.css`.

---

## License

MIT – free to use, modify and redistribute with attribution.
