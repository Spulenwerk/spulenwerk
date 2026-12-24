<script lang="ts">
	import { page } from '$app/state';
	import { t } from '#lib/sprache.ts';
</script>
<h1>{page.status === 404 ? t('Nicht gefunden') : t('Da ging was schief')}</h1>
<p>{page.error?.message}</p>
<a class="knopf" href="/">{t('Zur Farbwand')}</a>
