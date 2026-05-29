/**
 * Serversort Blueprint Addon
 * ServerSortWrapper.tsx
 *
 * Wraps the Pterodactyl server list page and adds server-side sorting.
 * Fetches sorted results from the addon's PHP API endpoint.
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import styled from 'styled-components/macro';
import tw from 'twin.macro';
import http from '@/api/http';
import { ServerContext } from '@/state/server';
import ServerRow from '@/components/dashboard/ServerRow';
import Spinner from '@/components/elements/Spinner';
import Pagination from '@/components/elements/Pagination';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faSort,
    faSortUp,
    faSortDown,
    faSyncAlt,
} from '@fortawesome/free-solid-svg-icons';

// ─── Types ────────────────────────────────────────────────────────────────────

type SortColumn = 'name' | 'status' | 'cpu' | 'memory' | 'disk' | 'node' | 'allocation';
type SortDirection = 'asc' | 'desc';

interface SortPreference {
    sort: SortColumn;
    direction: SortDirection;
}

interface ServerEntry {
    id: number;
    uuid: string;
    uuidShort: string;
    name: string;
    description: string;
    status: string | null;
    node: string;
    cpu: number;
    memory: number;
    disk: number;
    allocation: string;
}

interface PaginatedResponse {
    data: ServerEntry[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
}

// ─── Styled Components ────────────────────────────────────────────────────────

const Wrapper = styled.div`
    ${tw`w-full`}
`;

const SortBar = styled.div`
    ${tw`flex flex-wrap items-center gap-2 mb-4 p-3 rounded-lg`}
    background: rgba(var(--ptx-gray-600, 75 85 99) / 0.2);
    border: 1px solid rgba(var(--ptx-gray-500, 107 114 128) / 0.3);
`;

const SortLabel = styled.span`
    ${tw`text-sm font-medium mr-1`}
    color: var(--ptx-text-secondary, #9ca3af);
`;

const SortButton = styled.button<{ active: boolean; direction?: SortDirection }>`
    ${tw`flex items-center gap-1 px-3 py-1.5 rounded text-sm font-medium transition-all duration-150`}
    ${({ active }) =>
        active
            ? tw`text-white`
            : tw`text-gray-400 hover:text-gray-200`}

    background: ${({ active }) =>
        active ? 'rgba(99, 102, 241, 0.25)' : 'rgba(255,255,255,0.04)'};
    border: 1px solid ${({ active }) =>
        active ? 'rgba(99,102,241,0.6)' : 'rgba(255,255,255,0.08)'};

    &:hover {
        background: ${({ active }) =>
            active ? 'rgba(99,102,241,0.35)' : 'rgba(255,255,255,0.08)'};
    }

    svg {
        width: 12px;
        height: 12px;
        opacity: ${({ active }) => (active ? 1 : 0.5)};
    }
`;

const PerPageSelect = styled.select`
    ${tw`ml-auto px-2 py-1.5 rounded text-sm`}
    background: rgba(255,255,255,0.06);
    border: 1px solid rgba(255,255,255,0.1);
    color: #d1d5db;

    option {
        background: #1f2937;
    }
`;

const RefreshButton = styled.button`
    ${tw`p-1.5 rounded transition-all duration-150`}
    background: rgba(255,255,255,0.04);
    border: 1px solid rgba(255,255,255,0.08);
    color: #9ca3af;

    &:hover {
        color: #e5e7eb;
        background: rgba(255,255,255,0.1);
    }

    &.spinning svg {
        animation: spin 0.8s linear infinite;
    }

    @keyframes spin {
        to { transform: rotate(360deg); }
    }
`;

const StatsBar = styled.div`
    ${tw`text-xs mb-3`}
    color: #6b7280;
`;

const EmptyState = styled.div`
    ${tw`text-center py-12`}
    color: #6b7280;
`;

const ErrorBanner = styled.div`
    ${tw`text-sm px-4 py-3 rounded-lg mb-4`}
    background: rgba(239, 68, 68, 0.15);
    border: 1px solid rgba(239, 68, 68, 0.4);
    color: #fca5a5;
`;

// ─── Sort icon helper ─────────────────────────────────────────────────────────

function SortIcon({ column, active, direction }: { column: SortColumn; active: boolean; direction: SortDirection }) {
    if (!active) return <FontAwesomeIcon icon={faSort} />;
    return <FontAwesomeIcon icon={direction === 'asc' ? faSortUp : faSortDown} />;
}

// ─── Column definitions ───────────────────────────────────────────────────────

const SORT_COLUMNS: { key: SortColumn; label: string }[] = [
    { key: 'name',       label: 'Név' },
    { key: 'status',     label: 'Állapot' },
    { key: 'node',       label: 'Node' },
    { key: 'cpu',        label: 'CPU limit' },
    { key: 'memory',     label: 'RAM limit' },
    { key: 'disk',       label: 'Disk limit' },
    { key: 'allocation', label: 'Allokáció' },
];

// ─── Main Component ───────────────────────────────────────────────────────────

const ServerSortWrapper: React.FC = () => {
    const [sort, setSort]           = useState<SortColumn>('name');
    const [direction, setDirection] = useState<SortDirection>('asc');
    const [page, setPage]           = useState(1);
    const [perPage, setPerPage]     = useState(25);
    const [loading, setLoading]     = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError]         = useState<string | null>(null);
    const [response, setResponse]   = useState<PaginatedResponse | null>(null);
    const abortRef                  = useRef<AbortController | null>(null);

    // ── Fetch sorted servers ────────────────────────────────────────────────

    const fetchServers = useCallback(
        async (opts?: { silent?: boolean }) => {
            // Cancel any in-flight request
            if (abortRef.current) abortRef.current.abort();
            abortRef.current = new AbortController();

            if (!opts?.silent) setLoading(true);
            else setRefreshing(true);

            setError(null);

            try {
                const { data } = await http.get<PaginatedResponse>(
                    '/api/client/extensions/serversort/servers',
                    {
                        params: { sort, direction, page, per_page: perPage },
                        signal: abortRef.current.signal,
                    }
                );
                setResponse(data);
            } catch (err: any) {
                if (err.name !== 'CanceledError' && err.name !== 'AbortError') {
                    setError('Nem sikerült betölteni a szerverlistát. Próbáld újra.');
                }
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        },
        [sort, direction, page, perPage]
    );

    // ── Persist preference ──────────────────────────────────────────────────

    const savePreference = useCallback(
        async (newSort: SortColumn, newDir: SortDirection) => {
            try {
                await http.post('/api/client/extensions/serversort/preference', {
                    sort: newSort,
                    direction: newDir,
                });
            } catch {
                // Preference saving is best-effort; don't surface errors
            }
        },
        []
    );

    // ── Load saved preference on mount ──────────────────────────────────────

    useEffect(() => {
        http.get<SortPreference>('/api/client/extensions/serversort/preference')
            .then(({ data }) => {
                setSort(data.sort ?? 'name');
                setDirection(data.direction ?? 'asc');
            })
            .catch(() => {/* fallback to defaults */});
    }, []);

    // ── Re-fetch whenever sort/page/perPage changes ─────────────────────────

    useEffect(() => {
        fetchServers();
    }, [fetchServers]);

    // ── Column click handler ────────────────────────────────────────────────

    const handleSort = (col: SortColumn) => {
        let newDir: SortDirection = 'asc';
        if (col === sort) {
            newDir = direction === 'asc' ? 'desc' : 'asc';
        }
        setSort(col);
        setDirection(newDir);
        setPage(1);
        savePreference(col, newDir);
    };

    // ─── Render ─────────────────────────────────────────────────────────────

    return (
        <Wrapper>
            {/* Sort bar */}
            <SortBar>
                <SortLabel>Rendezés:</SortLabel>

                {SORT_COLUMNS.map((col) => (
                    <SortButton
                        key={col.key}
                        active={sort === col.key}
                        direction={direction}
                        onClick={() => handleSort(col.key)}
                        title={`Rendezés: ${col.label}`}
                    >
                        <SortIcon column={col.key} active={sort === col.key} direction={direction} />
                        {col.label}
                    </SortButton>
                ))}

                <RefreshButton
                    className={refreshing ? 'spinning' : ''}
                    onClick={() => fetchServers({ silent: true })}
                    title="Frissítés"
                >
                    <FontAwesomeIcon icon={faSyncAlt} />
                </RefreshButton>

                <PerPageSelect
                    value={perPage}
                    onChange={(e) => { setPerPage(Number(e.target.value)); setPage(1); }}
                    title="Elemek oldalanként"
                >
                    <option value={10}>10 / oldal</option>
                    <option value={25}>25 / oldal</option>
                    <option value={50}>50 / oldal</option>
                </PerPageSelect>
            </SortBar>

            {/* Stats */}
            {response && !loading && (
                <StatsBar>
                    {response.total} szerver összesen &mdash; {response.current_page}. oldal / {response.last_page}
                </StatsBar>
            )}

            {/* Error */}
            {error && <ErrorBanner>{error}</ErrorBanner>}

            {/* Server list */}
            {loading ? (
                <Spinner size="large" centered />
            ) : response && response.data.length > 0 ? (
                <>
                    {response.data.map((server) => (
                        <ServerRow
                            key={server.uuid}
                            // Pass required props; ServerRow reads from context but also accepts
                            // an override via the `server` prop on some panel versions.
                            server={{
                                id: server.id,
                                uuid: server.uuid,
                                uuidShort: server.uuidShort,
                                name: server.name,
                                description: server.description,
                                status: server.status,
                                node: server.node,
                                allocation: server.allocation,
                                limits: {
                                    cpu: server.cpu,
                                    memory: server.memory,
                                    disk: server.disk,
                                },
                                // Provide sane defaults for fields not returned by the sort API
                                isSuspended: server.status === 'suspended',
                                isInstalling: server.status === 'installing',
                                isTransferring: false,
                                features: [],
                                eggFeatures: [],
                                invocation: '',
                                dockerImage: '',
                                relationships: {
                                    allocations: { data: [] },
                                    variables: { data: [] },
                                },
                            } as any}
                        />
                    ))}

                    {/* Pagination */}
                    {response.last_page > 1 && (
                        <div css={tw`flex justify-center mt-6`}>
                            <Pagination
                                data={{
                                    currentPage: response.current_page,
                                    totalPages: response.last_page,
                                }}
                                onPageSelect={setPage}
                            />
                        </div>
                    )}
                </>
            ) : (
                <EmptyState>
                    <p>Nem találhatók szerverek.</p>
                </EmptyState>
            )}
        </Wrapper>
    );
};

export default ServerSortWrapper;
