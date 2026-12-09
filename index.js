/**
 * Host half of the dsh-side-chat bundle.
 *
 * The whole feature lives in the web client (see client.js), which the
 * client-modules system mounts from the package's `./client` export.
 * The host row is a no-op placeholder: its presence in the cordis graph is
 * what publishes the bundle's client entry to the page.
 */
export function apply() {}
