import { Router } from 'express'
import { requireUser } from '../auth.js'
import { resolveCommentGame } from '../library.js'
import {
  createGameComment, deleteGameComment, readGameComments, setGameCommentLike, validateCommentContent,
} from '../comments.js'

const router = Router()

function positiveId(raw) {
  const value = Number(raw)
  return Number.isInteger(value) && value > 0 ? value : null
}

async function commentGame(req, res) {
  const game = await resolveCommentGame(req.user, req.params.id)
  if (!game) {
    res.status(404).json({ error: '找不到这款游戏' })
    return null
  }
  return game
}

router.get('/games/:id/comments', async (req, res) => {
  const game = await commentGame(req, res)
  if (!game) return
  const comments = await readGameComments(game.appId, req.user?.id ?? null)
  res.json({ gameId: game.id, appId: game.appId, count: comments.length, comments })
})

router.post('/games/:id/comments', requireUser, async (req, res) => {
  const game = await commentGame(req, res)
  if (!game) return
  const checked = validateCommentContent(req.body?.content)
  if (checked.error) return res.status(400).json({ error: checked.error })
  let parentId = null
  if (req.body?.parentId != null) {
    parentId = positiveId(req.body.parentId)
    if (parentId == null) return res.status(400).json({ error: '回复目标无效' })
  }
  const result = await createGameComment({
    appId: game.appId,
    userId: req.user.id,
    content: checked.content,
    parentId,
  })
  if (result.error) return res.status(result.status).json({ error: result.error })
  res.status(201).json(result)
})

router.delete('/comments/:id', requireUser, async (req, res) => {
  const commentId = positiveId(req.params.id)
  if (commentId == null) return res.status(404).json({ error: '评论不存在' })
  const result = await deleteGameComment(commentId, req.user.id)
  if (result.error) return res.status(result.status).json({ error: result.error })
  res.json(result)
})

router.put('/comments/:id/like', requireUser, async (req, res) => {
  const commentId = positiveId(req.params.id)
  if (commentId == null) return res.status(404).json({ error: '评论不存在' })
  const result = await setGameCommentLike(commentId, req.user.id, true)
  if (result.error) return res.status(result.status).json({ error: result.error })
  res.json(result)
})

router.delete('/comments/:id/like', requireUser, async (req, res) => {
  const commentId = positiveId(req.params.id)
  if (commentId == null) return res.status(404).json({ error: '评论不存在' })
  const result = await setGameCommentLike(commentId, req.user.id, false)
  if (result.error) return res.status(result.status).json({ error: result.error })
  res.json(result)
})

export default router
