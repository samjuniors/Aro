// The Aro desktop REST/WS client compatibility barrel.
// Exports all API bindings and type definitions, providing native `@/aro` imports.

export * from './hermes'
export { hermesApi as aroApi, HermesGateway as AroGateway } from './api/client'

