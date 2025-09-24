type Env = { DB: D1Database; ENV: string; ADMIN_SECRET?: string }

function json(data: unknown, status = 200, headers: HeadersInit = {}) {
  const h = new Headers({ 'Content-Type': 'application/json', ...headers })
  return new Response(JSON.stringify(data), { status, headers: h })
}

function corsHeaders(origin: string | null): HeadersInit {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-admin-secret',
  }
}

function difficultyForStreak(streak: number): 'very-easy' | 'easy' | 'medium' | 'hard' | 'very-hard' {
  if (streak >= 13) return 'very-hard'
  if (streak >= 9) return 'hard'
  if (streak >= 6) return 'medium'
  if (streak >= 3) return 'easy'
  return 'very-easy'
}

function normalizeDifficulty(input: unknown): 'very-easy' | 'easy' | 'medium' | 'hard' | 'very-hard' {
  const s = String(input || '').toLowerCase().replace(/_/g, '-').replace(/\s+/g, '-')
  const map: Record<string, 'very-easy' | 'easy' | 'medium' | 'hard' | 'very-hard'> = {
    'very-easy': 'very-easy', 'very easy': 'very-easy', 'veryeasy': 'very-easy',
    'easy': 'easy',
    'med': 'medium', 'medium': 'medium',
    'hard': 'hard',
    'very-hard': 'very-hard', 'very hard': 'very-hard', 'veryhard': 'very-hard'
  }
  return map[s] ?? 'easy'
}

function normalizeAudience(input: unknown): 'kids' | 'adult' {
  const s = String(input || '').toLowerCase()
  if (['kids', 'kid', 'children', 'child'].includes(s)) return 'kids'
  return 'adult'
}

async function handleRequest(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url)
  const origin = req.headers.get('Origin')
  const method = req.method.toUpperCase()
  const path = url.pathname

  // CORS preflight
  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(origin) })
  }

  // Health
  if (method === 'GET' && path === '/') {
    return json({ ok: true, env: env.ENV }, 200, corsHeaders(origin))
  }

  // GET /questions
  if (method === 'GET' && path === '/questions') {
    const audience = url.searchParams.get('audience')
    const difficulty = url.searchParams.get('difficulty')
    const category = url.searchParams.get('category')
    const locale = url.searchParams.get('locale')
    const limit = Number(url.searchParams.get('limit') || '20')
    const random = url.searchParams.get('random') === 'true'

    const constraints: string[] = []
    const params: any[] = []
    if (audience) { constraints.push('q.audience = ?'); params.push(audience) }
    if (difficulty) { constraints.push('q.difficulty = ?'); params.push(difficulty) }
    if (category) { constraints.push('q.category = ?'); params.push(category) }
    if (locale) { constraints.push('q.locale = ?'); params.push(locale) }
    const where = constraints.length ? `WHERE ${constraints.join(' AND ')}` : ''
    const order = random ? 'ORDER BY RANDOM()' : 'ORDER BY q.created_at DESC'
    const sql = `
      SELECT q.*,
        json_group_array(json_object('id', c.id, 'text', c.text)) as options,
        (SELECT json_group_array(tag) FROM question_tags qt WHERE qt.question_id = q.id) as tags
      FROM questions q
      JOIN choices c ON c.question_id = q.id
      ${where}
      GROUP BY q.id
      ${order}
      LIMIT ?
    `
    params.push(limit)
    const { results } = await env.DB.prepare(sql).bind(...params).all()
    const mapped = (results || []).map((row: any) => ({
      id: row.id,
      question: row.question,
      explanation: row.explanation ?? '',
      difficulty: row.difficulty,
      audience: row.audience,
      category: row.category,
      locale: row.locale,
      tags: JSON.parse(row.tags ?? '[]'),
      options: JSON.parse(row.options ?? '[]')
    }))
    return json(mapped, 200, corsHeaders(origin))
  }

  // GET /questions/:id
  if (method === 'GET' && path.startsWith('/questions/')) {
    const id = path.split('/')[2]
    const sql = `
      SELECT q.*,
        json_group_array(json_object('id', c.id, 'text', c.text)) as options,
        (SELECT json_group_array(tag) FROM question_tags qt WHERE qt.question_id = q.id) as tags
      FROM questions q
      LEFT JOIN choices c ON c.question_id = q.id
      WHERE q.id = ?
      GROUP BY q.id
      LIMIT 1
    `
    const row = await env.DB.prepare(sql).bind(id).first()
    if (!row) return new Response('Not found', { status: 404, headers: corsHeaders(origin) })
    const r: any = row
    return json({
      id: r.id,
      question: r.question,
      explanation: r.explanation ?? '',
      difficulty: r.difficulty,
      audience: r.audience,
      category: r.category,
      locale: r.locale,
      tags: JSON.parse(r.tags ?? '[]'),
      options: JSON.parse(r.options ?? '[]')
    }, 200, corsHeaders(origin))
  }

  // POST /answers
  if (method === 'POST' && path === '/answers') {
    const body = await req.json().catch(() => ({})) as any
    const questionId = String(body.questionId || '')
    const chosenOptionId = String(body.chosenOptionId || '')
    if (!questionId || !chosenOptionId) return json({ error: 'Invalid body' }, 400, corsHeaders(origin))
    const row = await env.DB.prepare('SELECT is_correct FROM choices WHERE question_id = ? AND id = ?')
      .bind(questionId, chosenOptionId).first()
    if (!row) return json({ correct: false }, 200, corsHeaders(origin))
    const correct = ((row as any).is_correct ?? 0) === 1
    let explanation: string | undefined
    if (correct) {
      const q = await env.DB.prepare('SELECT explanation FROM questions WHERE id = ?').bind(questionId).first()
      explanation = q ? (q as any).explanation ?? '' : ''
    }
    return json({ correct, explanation }, 200, corsHeaders(origin))
  }

  // GET /questions/next
  if (method === 'GET' && path === '/questions/next') {
    const audience = url.searchParams.get('audience')
    const category = url.searchParams.get('category')
    const streak = parseInt(url.searchParams.get('streak') || '0', 10) || 0
    const target = difficultyForStreak(streak)
    const whereParts = ['q.difficulty = ?']
    const params: any[] = [target]
    if (audience) { whereParts.push('q.audience = ?'); params.push(audience) }
    if (category) { whereParts.push('q.category = ?'); params.push(category) }
    const where = `WHERE ${whereParts.join(' AND ')}`
    const sql = `
      SELECT q.*,
        json_group_array(json_object('id', c.id, 'text', c.text)) as options
      FROM questions q
      JOIN choices c ON c.question_id = q.id
      ${where}
      GROUP BY q.id
      ORDER BY RANDOM()
      LIMIT 1
    `
    const row = await env.DB.prepare(sql).bind(...params).first()
    if (!row) return json(null, 200, corsHeaders(origin))
    const r: any = row
    return json({
      id: r.id,
      question: r.question,
      difficulty: r.difficulty,
      audience: r.audience,
      category: r.category,
      locale: r.locale,
      options: JSON.parse(r.options ?? '[]')
    }, 200, corsHeaders(origin))
  }

  // Admin: POST /admin/questions
  if (method === 'POST' && path === '/admin/questions') {
    const auth = req.headers.get('x-admin-secret') || ''
    if (!env.ADMIN_SECRET || auth !== env.ADMIN_SECRET) return json({ error: 'Unauthorized' }, 401, corsHeaders(origin))
    const body = await req.json().catch(() => ({})) as any
    const required = ['question', 'options']
    for (const k of required) { if (!(k in body)) return json({ error: `Missing ${k}` }, 400, corsHeaders(origin)) }
    const q = body
    const options: any[] = Array.isArray(q.options) ? q.options : []
    const correctCount = options.filter(o => !!o.isCorrect).length
    if (correctCount !== 1) {
      return json({ error: 'Exactly one option must have isCorrect=true' }, 400, corsHeaders(origin))
    }
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    try {
      await env.DB.exec('BEGIN')
      await env.DB.prepare('INSERT INTO questions (id, question, explanation, difficulty, locale, audience, category, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(
          id,
          String(q.question),
          String(q.explanation || ''),
          normalizeDifficulty(q.difficulty),
          String(q.locale || 'de-DE'),
          normalizeAudience(q.audience ?? 'adult'),
          String(q.category || 'general'),
          now,
          now
        )
        .run()
      const tags: string[] = Array.isArray(q.tags) ? q.tags : []
      for (const tag of tags) {
        await env.DB.prepare('INSERT INTO question_tags (question_id, tag) VALUES (?, ?)').bind(id, String(tag)).run()
      }
      for (const opt of options) {
        await env.DB.prepare('INSERT INTO choices (id, question_id, text, is_correct) VALUES (?, ?, ?, ?)')
          .bind(String(opt.id), id, String(opt.text), opt.isCorrect ? 1 : 0)
          .run()
      }
      await env.DB.exec('COMMIT')
      return json({ id }, 201, corsHeaders(origin))
    } catch (e) {
      await env.DB.exec('ROLLBACK').catch(() => {})
      return json({ error: 'Failed to insert' }, 500, corsHeaders(origin))
    }
  }

  // Admin: PATCH /admin/questions/:id
  if (method === 'PATCH' && path.startsWith('/admin/questions/')) {
    const auth = req.headers.get('x-admin-secret') || ''
    if (!env.ADMIN_SECRET || auth !== env.ADMIN_SECRET) return json({ error: 'Unauthorized' }, 401, corsHeaders(origin))
    const id = path.split('/')[3]
    const body = await req.json().catch(() => ({})) as any
    const now = new Date().toISOString()
    try {
      await env.DB.exec('BEGIN')
      if ('question' in body || 'explanation' in body || 'difficulty' in body || 'locale' in body || 'audience' in body || 'category' in body) {
        await env.DB.prepare('UPDATE questions SET question = COALESCE(?, question), explanation = COALESCE(?, explanation), difficulty = COALESCE(?, difficulty), locale = COALESCE(?, locale), audience = COALESCE(?, audience), category = COALESCE(?, category), updated_at = ? WHERE id = ?')
          .bind(
            body.question ?? null,
            body.explanation ?? null,
            body.difficulty ? normalizeDifficulty(body.difficulty) : null,
            body.locale ?? null,
            body.audience ? normalizeAudience(body.audience) : null,
            body.category ?? null,
            now,
            id
          )
          .run()
      }
      if ('tags' in body) {
        await env.DB.prepare('DELETE FROM question_tags WHERE question_id = ?').bind(id).run()
        const tags: string[] = Array.isArray(body.tags) ? body.tags : []
        for (const tag of tags) {
          await env.DB.prepare('INSERT INTO question_tags (question_id, tag) VALUES (?, ?)').bind(id, String(tag)).run()
        }
      }
      if ('options' in body) {
        await env.DB.prepare('DELETE FROM choices WHERE question_id = ?').bind(id).run()
        const options: any[] = Array.isArray(body.options) ? body.options : []
        const correctCount = options.filter(o => !!o.isCorrect).length
        if (correctCount !== 1) {
          await env.DB.exec('ROLLBACK').catch(() => {})
          return json({ error: 'Exactly one option must have isCorrect=true' }, 400, corsHeaders(origin))
        }
        for (const opt of options) {
          await env.DB.prepare('INSERT INTO choices (id, question_id, text, is_correct) VALUES (?, ?, ?, ?)')
            .bind(String(opt.id), id, String(opt.text), opt.isCorrect ? 1 : 0)
            .run()
        }
      }
      await env.DB.exec('COMMIT')
      return json({ id }, 200, corsHeaders(origin))
    } catch (e) {
      await env.DB.exec('ROLLBACK').catch(() => {})
      return json({ error: 'Failed to update' }, 500, corsHeaders(origin))
    }
  }

  // Admin: DELETE /admin/questions/:id
  if (method === 'DELETE' && path.startsWith('/admin/questions/')) {
    const auth = req.headers.get('x-admin-secret') || ''
    if (!env.ADMIN_SECRET || auth !== env.ADMIN_SECRET) return json({ error: 'Unauthorized' }, 401, corsHeaders(origin))
    const id = path.split('/')[3]
    await env.DB.prepare('DELETE FROM choices WHERE question_id = ?').bind(id).run()
    await env.DB.prepare('DELETE FROM question_tags WHERE question_id = ?').bind(id).run()
    await env.DB.prepare('DELETE FROM questions WHERE id = ?').bind(id).run()
    return json({ ok: true }, 200, corsHeaders(origin))
  }

  // Admin: POST /admin/import  (bulk import array)
  if (method === 'POST' && path === '/admin/import') {
    const auth = req.headers.get('x-admin-secret') || ''
    if (!env.ADMIN_SECRET || auth !== env.ADMIN_SECRET) return json({ error: 'Unauthorized' }, 401, corsHeaders(origin))
    const list = await req.json().catch(() => []) as any[]
    if (!Array.isArray(list)) return json({ error: 'Expected array' }, 400, corsHeaders(origin))
    const results: any[] = []
    for (const item of list) {
      const id = crypto.randomUUID()
      const now = new Date().toISOString()
      try {
        const options: any[] = Array.isArray(item.options) ? item.options : []
        const correctCount = options.filter(o => !!o.isCorrect).length
        if (correctCount !== 1) {
          results.push({ ok: false, error: 'Exactly one option must have isCorrect=true', question: item.question })
          continue
        }
        await env.DB.exec('BEGIN')
        await env.DB.prepare('INSERT INTO questions (id, question, explanation, difficulty, locale, audience, category, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(
            id,
            String(item.question),
            String(item.explanation || ''),
            normalizeDifficulty(item.difficulty),
            String(item.locale || 'de-DE'),
            normalizeAudience(item.audience || 'adult'),
            String(item.category || 'general'),
            now,
            now
          ).run()
        const tags: string[] = Array.isArray(item.tags) ? item.tags : []
        for (const tag of tags) {
          await env.DB.prepare('INSERT INTO question_tags (question_id, tag) VALUES (?, ?)').bind(id, String(tag)).run()
        }
        for (const opt of options) {
          await env.DB.prepare('INSERT INTO choices (id, question_id, text, is_correct) VALUES (?, ?, ?, ?)')
            .bind(String(opt.id), id, String(opt.text), opt.isCorrect ? 1 : 0)
            .run()
        }
        await env.DB.exec('COMMIT')
        results.push({ ok: true, id })
      } catch (e: any) {
        await env.DB.exec('ROLLBACK').catch(() => {})
        results.push({ ok: false, error: String(e && e.message || e), question: item.question })
      }
    }
    return json({ ok: true, results }, 207, corsHeaders(origin))
  }

  return new Response('Not found', { status: 404, headers: corsHeaders(origin) })
}

export default { fetch: handleRequest }


