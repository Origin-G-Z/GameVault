import catalog from '../data/games.js'
import { createLocalProfile } from './local.js'

const reviews = import.meta.glob('../data/reviews/*.js', { import: 'default' })

export const builtin = {
  ...createLocalProfile(catalog.filter(game => game.isFavorite).map(game => game.id)),
  listGames: () => catalog,
  loadReview: id => reviews[`../data/reviews/${id}.js`](),
}
