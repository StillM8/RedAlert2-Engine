import React, { useCallback, useEffect, useState } from 'react';
import { List, ListItem } from '@/gui/component/List';
import { CnCNetMasterClient, type CnCNetTunnel } from '@/network/cncnet/CnCNetMasterClient';
import { CnCNetStatusClient, type CnCNetStatus } from '@/network/cncnet/CnCNetStatusClient';

interface Strings {
    get(key: string, ...args: any[]): string;
}

interface CnCNetProps {
    strings: Strings;
    /** The tunnel the player chose, when they have chosen one. */
    onSelectTunnel?: (tunnel: CnCNetTunnel) => void;
    /** The relay's WebSocket address, when the player has set one. */
    relayUrl?: string;
}

/**
 * The C&C Net server list.
 *
 * The list is the one the C&C Net service publishes, read in the form the
 * C&C Net client itself reads, so the engine and the client agree about
 * which servers exist. The status line above it reports how many players
 * are online, which is the same number the C&C Net client shows.
 */
export const CnCNet: React.FC<CnCNetProps> = ({ strings, onSelectTunnel }) => {
    const [tunnels, setTunnels] = useState<CnCNetTunnel[]>([]);
    const [status, setStatus] = useState<CnCNetStatus | undefined>(undefined);
    const [error, setError] = useState<string | undefined>(undefined);
    const [selected, setSelected] = useState<string | undefined>(undefined);
    const [refreshing, setRefreshing] = useState(false);

    const refresh = useCallback(async () => {
        setRefreshing(true);
        setError(undefined);
        try {
            const master = new CnCNetMasterClient();
            const [theTunnels, theStatus] = await Promise.all([
                master.listTunnels(),
                new CnCNetStatusClient().getStatus().catch(() => undefined),
            ]);
            setTunnels(theTunnels);
            setStatus(theStatus);
        }
        catch (failure: any) {
            setError(String(failure?.message ?? failure));
        }
        finally {
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        void refresh();
        // The list is refreshed on a timer, because the number of players on
        // a server changes while the player looks at it.
        const timer = setInterval(() => { void refresh(); }, 30_000);
        return () => clearInterval(timer);
    }, [refresh]);

    const choose = useCallback((tunnel: CnCNetTunnel) => {
        setSelected(`${tunnel.address}:${tunnel.port}`);
        onSelectTunnel?.(tunnel);
    }, [onSelectTunnel]);

    return (
        <div className="cncnet">
            <div className="list-title">
                {status
                    ? `${strings.get('GUI:CnCNetOnline') || 'Players online'}: ${status.total}`
                    : (strings.get('GUI:CnCNetOnline') || 'Players online')}
            </div>
            <List
                title={strings.get('GUI:CnCNetServers') || 'C&C Net servers'}
                className="cncnet-server-list"
            >
                {error && <ListItem disabled>{error}</ListItem>}
                {!error && tunnels.length === 0 && (
                    <ListItem disabled>
                        {refreshing
                            ? (strings.get('GUI:CnCNetLoading') || 'Loading...')
                            : (strings.get('GUI:CnCNetNoServers') || 'No servers found')}
                    </ListItem>
                )}
                {tunnels.map((tunnel) => {
                    const key = `${tunnel.address}:${tunnel.port}`;
                    return (
                        <ListItem
                            key={key}
                            selected={selected === key}
                            onClick={() => choose(tunnel)}
                            tooltip={`${tunnel.name} - ${tunnel.address}:${tunnel.port}`}
                        >
                            {tunnel.name}
                            {tunnel.country ? ` (${tunnel.country})` : ''} - {tunnel.clients}/{tunnel.maxClients}
                        </ListItem>
                    );
                })}
            </List>
        </div>
    );
};
