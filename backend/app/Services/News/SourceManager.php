<?php
namespace App\Services\News;
use App\Models\NewsSource;
use App\Models\TelegramAdmin;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

class SourceManager
{
    /** @param TelegramAdmin|User $admin */
    public function save(array $input, $admin, ?NewsSource $source = null): NewsSource
    {
        abort_unless(($admin instanceof TelegramAdmin && $admin->is_active) || ($admin instanceof User && $admin->isAdmin()), 403);
        $data = Validator::make($input, [
            'name' => ['required', 'string', 'max:150'], 'slug' => ['required','alpha_dash','max:160'],
            'website_url' => ['required','string','max:2048'], 'feed_url' => ['nullable','string','max:2048'],
            'feed_format' => ['required',Rule::in(['rss','atom','api'])],
            'source_type' => ['required',Rule::in(['publisher','health_agency','research','dataset'])],
            'is_active' => ['required','boolean'], 'license_notes' => ['nullable','string','max:5000'],
            'fetch_full_content' => ['sometimes','boolean'],
        ])->validate();
        if (!$source && !array_key_exists('fetch_full_content', $data)) $data['fetch_full_content'] = false;
        $data['website_url'] = SafeFeedClient::canonical($data['website_url']);
        $data['domain'] = parse_url($data['website_url'], PHP_URL_HOST);
        if (!empty($data['feed_url'])) $data['feed_url'] = SafeFeedClient::canonical($data['feed_url']);
        // Adding a removed domain brings back its collection settings without
        // breaking the source references on existing articles and review history.
        $restore = false;
        if (!$source) {
            $source = NewsSource::onlyTrashed()->where('domain', $data['domain'])->first();
            if ($source) { $restore = true; $data['slug'] = $source->slug; }
        }
        Validator::make($data, [
            'domain'=>[Rule::unique('news_sources')->ignore($source->id ?? null)],
            'slug'=>[Rule::unique('news_sources')->ignore($source->id ?? null)],
            'feed_url'=>[$data['is_active'] ? 'required' : 'nullable'],
        ])->validate();
        return DB::transaction(function () use ($source, $data, $admin, $restore) {
            $source = $source ? NewsSource::withTrashed()->lockForUpdate()->findOrFail($source->id) : new NewsSource();
            if ($restore && $source->trashed()) $source->restore();
            elseif ($source->trashed()) abort(409, 'This source was removed. Add it again to restore it.');
            $source->fill($data); $changes = $source->getDirty(); $source->save();
            if ($admin instanceof TelegramAdmin) {
                DB::table('news_source_changes')->insert(['source_id'=>$source->id,'admin_id'=>$admin->id,'changes'=>json_encode($changes),'created_at'=>now()]);
            } else {
                // Record field names, not feed URL query strings which may contain API keys.
                AdminAudit::record($admin, 'source.saved', 'source', (string)$source->id, ['fields'=>array_keys($changes)]);
            }
            return $source;
        });
    }
}
