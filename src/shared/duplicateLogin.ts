type SavedLogin = { host: string; hostname?: string; ip?: string; username: string }

export function duplicateLogin(
    host: string, username: string, saved: SavedLogin[], discovered: { name: string; ip: string }[],
): string {
    const address = host.trim().toLowerCase()
    const user = username.trim()
    if (!address || !user) return ''

    const aliases = new Set([address])
    for (const server of discovered) {
        const name = server.name?.toLowerCase()
        if (server.ip === address || name === address) {
            if (name) aliases.add(name)
            if (server.ip) aliases.add(server.ip)
        }
    }
    const exists = saved.some(server => server.username === user &&
        [server.host, server.hostname, server.ip].some(value => value && aliases.has(value.toLowerCase())))
    return exists ? `${user}@${host.trim()} is already saved. Use Manage Connections to edit it.` : ''
}
