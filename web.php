<?php

use Illuminate\Support\Facades\Route;
use Pterodactyl\Http\Controllers\Extensions\Serversort\ServersortController;

/*
|--------------------------------------------------------------------------
| Serversort Blueprint Addon Routes
|--------------------------------------------------------------------------
|
| These routes are injected into Pterodactyl's client route group by
| Blueprint. They provide a simple REST API for sort preferences and
| server-side sorted server list data.
|
*/

Route::prefix('/extensions/serversort')->middleware(['auth:sanctum'])->group(function () {
    // GET  /api/client/extensions/serversort/preference
    Route::get('/preference', [ServersortController::class, 'getPreference'])
        ->name('api:client:ext:serversort.preference.get');

    // POST /api/client/extensions/serversort/preference
    Route::post('/preference', [ServersortController::class, 'setPreference'])
        ->name('api:client:ext:serversort.preference.set');

    // GET  /api/client/extensions/serversort/servers?sort=name&direction=asc&page=1&per_page=25
    Route::get('/servers', [ServersortController::class, 'getSortedServers'])
        ->name('api:client:ext:serversort.servers');
});
