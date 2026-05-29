<?php

namespace Pterodactyl\Http\Controllers\Extensions\Serversort;

use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Pterodactyl\Http\Controllers\Controller;

class ServersortController extends Controller
{
    /**
     * Return the user's current sort preference stored in session.
     */
    public function getPreference(Request $request): JsonResponse
    {
        $prefs = $request->session()->get('serversort_prefs', [
            'sort'      => 'name',
            'direction' => 'asc',
        ]);

        return response()->json($prefs);
    }

    /**
     * Save the user's sort preference to session.
     */
    public function setPreference(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'sort'      => ['required', 'string', 'in:name,status,cpu,memory,disk,node,allocation'],
            'direction' => ['required', 'string', 'in:asc,desc'],
        ]);

        $request->session()->put('serversort_prefs', $validated);

        return response()->json(['success' => true]);
    }

    /**
     * Return the server list sorted by the requested column.
     * Queries the existing Pterodactyl server repository with sorting applied.
     */
    public function getSortedServers(Request $request): JsonResponse
    {
        $sort      = $request->input('sort', 'name');
        $direction = $request->input('direction', 'asc');
        $page      = max(1, (int) $request->input('page', 1));
        $perPage   = min(50, max(5, (int) $request->input('per_page', 25)));

        /** @var \Pterodactyl\Repositories\Eloquent\ServerRepository $repo */
        $repo = app(\Pterodactyl\Repositories\Eloquent\ServerRepository::class);

        $allowedSorts = [
            'name'       => 'servers.name',
            'status'     => 'servers.status',
            'node'       => 'nodes.name',
            'allocation' => 'allocations.ip_alias',
        ];

        // For resource-based sorts (cpu, memory, disk) we sort in the DB by limits
        $resourceSorts = [
            'cpu'    => 'servers.cpu',
            'memory' => 'servers.memory',
            'disk'   => 'servers.disk',
        ];

        $user = $request->user();

        $query = \Pterodactyl\Models\Server::query()
            ->with(['node', 'allocation', 'user'])
            ->leftJoin('nodes', 'servers.node_id', '=', 'nodes.id')
            ->leftJoin('allocations', 'servers.allocation_id', '=', 'allocations.id')
            ->select('servers.*');

        // Restrict to servers the user can access
        if (!$user->root_admin) {
            $query->whereIn('servers.id', function ($sub) use ($user) {
                $sub->select('server_id')
                    ->from('subusers')
                    ->where('user_id', $user->id)
                    ->union(
                        \DB::table('servers')
                            ->select('id as server_id')
                            ->where('owner_id', $user->id)
                    );
            });
        }

        $dir = $direction === 'desc' ? 'desc' : 'asc';

        if (isset($allowedSorts[$sort])) {
            $query->orderBy($allowedSorts[$sort], $dir);
        } elseif (isset($resourceSorts[$sort])) {
            $query->orderBy($resourceSorts[$sort], $dir);
        } else {
            $query->orderBy('servers.name', 'asc');
        }

        $paginated = $query->paginate($perPage, ['*'], 'page', $page);

        $data = $paginated->getCollection()->map(function ($server) {
            return [
                'id'          => $server->id,
                'uuid'        => $server->uuid,
                'uuidShort'   => $server->uuidShort,
                'name'        => $server->name,
                'description' => $server->description,
                'status'      => $server->status,
                'node'        => $server->node ? $server->node->name : '',
                'cpu'         => $server->cpu,
                'memory'      => $server->memory,
                'disk'        => $server->disk,
                'allocation'  => isset($server->allocation) && $server->allocation
                    ? (($server->allocation->ip_alias ?: $server->allocation->ip) . ':' . $server->allocation->port)
                    : '',
            ];
        })->values()->all();

        return response()->json([
            'data'         => $data,
            'current_page' => $paginated->currentPage(),
            'last_page'    => $paginated->lastPage(),
            'per_page'     => $paginated->perPage(),
            'total'        => $paginated->total(),
        ]);
    }
}
