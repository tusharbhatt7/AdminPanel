import React, { useCallback, useState, useEffect, useMemo } from 'react';
import { collection, query, getDocs, addDoc, deleteDoc, doc } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { db, storage } from '../firebase';
import { ImageOff, MonitorPlay, Play, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import {
    Banner, ConfirmDialog, Dialog, Empty, Field, Lightbox, LoadError, PageHeader, Spinner, Stat, StatGrid,
} from '../components/ui';
import { useAuth } from '../lib/useAuth';
import { PERMISSIONS } from '../lib/roles';
import { recordAudit, AUDIT_ACTIONS } from '../services/auditService';

const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

// The audit found a second, typo'd counter on some ad documents: "impressions "
// with a trailing space. Read both so the UI never under-reports, and say so.
const STRAY_KEY = 'impressions ';
const impressionsOf = (ad) => Number(ad.impressions || 0) + Number(ad[STRAY_KEY] || 0);
const hasStrayField = (ad) => Object.prototype.hasOwnProperty.call(ad, STRAY_KEY);

export default function Advertisements() {
    const { actor, can } = useAuth();
    const mayWrite = can(PERMISSIONS.ADS_WRITE);
    const [ads, setAds] = useState([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [showUploadModal, setShowUploadModal] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [selectedAd, setSelectedAd] = useState(null);

    // Form State
    const [file, setFile] = useState(null);
    const [adPrice, setAdPrice] = useState('');

    const [loadError, setLoadError] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [deleteBusy, setDeleteBusy] = useState(false);

    const fetchAds = useCallback(async () => {
        setLoading(true);
        try {
            const q = query(collection(db, 'user_ads'));
            const querySnapshot = await getDocs(q);
            const adsData = querySnapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setAds(adsData);
            setLoadError(null);
        } catch (error) {
            console.error("Error fetching ads:", error);
            setLoadError(error);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchAds(); }, [fetchAds]);

    const handleFileChange = (e) => {
        if (e.target.files[0]) {
            setFile(e.target.files[0]);
        }
    };

    const handleUpload = async (e) => {
        e.preventDefault();
        if (!file || !adPrice) {
            toast.error("Please provide both file and price");
            return;
        }

        setUploading(true);
        const fileType = file.type.startsWith('video/') ? 'video' : 'image';
        const storageRef = ref(storage, `ads/${Date.now()}_${file.name}`);
        const uploadTask = uploadBytesResumable(storageRef, file);

        uploadTask.on('state_changed',
            (snapshot) => {
                const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                setUploadProgress(progress);
            },
            (error) => {
                console.error("Upload error:", error);
                toast.error("Failed to upload file");
                setUploading(false);
            },
            async () => {
                try {
                    const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
                    const newAdId = `ad_${Date.now()}`;

                    await addDoc(collection(db, 'user_ads'), {
                        adId: newAdId,
                        adPrice: Number(adPrice),
                        adType: fileType,
                        adUrl: downloadURL,
                        impressions: 0
                    });

                    await recordAudit({
                        actor, action: AUDIT_ACTIONS.AD_CREATED, targetType: 'advertisement',
                        targetId: newAdId, targetLabel: newAdId,
                        metadata: { adType: fileType, adPrice: Number(adPrice), fileName: file.name },
                    });
                    toast.success("Advertisement uploaded successfully");
                    setShowUploadModal(false);
                    setFile(null);
                    setAdPrice('');
                    setUploadProgress(0);
                    fetchAds();
                } catch (error) {
                    console.error("Error saving ad details:", error);
                    toast.error("Failed to save advertisement details");
                } finally {
                    setUploading(false);
                }
            }
        );
    };

    const handleDelete = async (ad) => {
        setDeleteBusy(true);
        try {
            // Delete document from Firestore
            await deleteDoc(doc(db, 'user_ads', ad.id));

            // Attempt to delete file from Storage
            try {
                const fileRef = ref(storage, ad.adUrl);
                await deleteObject(fileRef);
            } catch (storageError) {
                console.warn("Could not delete file from storage. It might have been already deleted or the URL is invalid.", storageError);
            }

            await recordAudit({
                actor, action: AUDIT_ACTIONS.AD_DELETED, targetType: 'advertisement',
                targetId: ad.id, targetLabel: ad.adId || ad.id,
                metadata: { adType: ad.adType, adPrice: ad.adPrice },
            });
            toast.success("Advertisement deleted successfully");
            fetchAds();
        } catch (error) {
            console.error("Error deleting ad:", error);
            toast.error("Failed to delete advertisement");
        } finally {
            setDeleteBusy(false);
            setDeleting(null);
        }
    };

    const stats = useMemo(() => {
        const impressions = ads.reduce((a, ad) => a + impressionsOf(ad), 0);
        const prices = ads.map((a) => Number(a.adPrice || 0)).filter((n) => n > 0);
        return {
            total: ads.length,
            active: ads.filter((a) => a.isActive !== false).length,
            impressions,
            avgPrice: prices.length ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length) : 0,
            stray: ads.filter(hasStrayField).length,
        };
    }, [ads]);

    const upload = mayWrite && (
        <button type="button" onClick={() => setShowUploadModal(true)} className="btn btn-primary"><Plus /> Upload ad</button>
    );
    const closeUpload = uploading ? undefined : () => setShowUploadModal(false);

    return (
        <div className="flex flex-col gap-6">
            <PageHeader title="Advertisements" actions={upload}>In-app promotional banners and videos served to riders.</PageHeader>

            {loadError ? <LoadError error={loadError} what="Advertisements" /> : (
                <>
                    <StatGrid>
                        <Stat label="Total ads" loading={loading} value={stats.total.toLocaleString('en-IN')} />
                        <Stat label="Active" loading={loading} value={stats.active.toLocaleString('en-IN')} />
                        <Stat label="Total impressions" loading={loading} value={stats.impressions.toLocaleString('en-IN')} />
                        <Stat label="Average price" loading={loading} value={money(stats.avgPrice)} />
                    </StatGrid>

                    {stats.stray > 0 && (
                        <Banner tone="warn">
                            <strong>{stats.stray}</strong> of these documents carry a second impression counter named{' '}
                            <code className="font-mono text-xs text-fg">&quot;impressions&nbsp;&quot;</code> with a trailing space. Both are
                            counted above, but whichever writer produced it should be fixed.
                        </Banner>
                    )}

                    {loading ? (
                        <div role="status" aria-label="Loading" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-72 rounded-xl" />)}
                        </div>
                    ) : ads.length === 0 ? (
                        <div className="card">
                            <Empty icon={MonitorPlay} title="No advertisements yet" action={upload}>Upload a banner or video to start serving ads.</Empty>
                        </div>
                    ) : (
                        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                            {ads.map((ad) => (
                                <AdCard key={ad.id} ad={ad} onPreview={() => setSelectedAd(ad)} onDelete={mayWrite ? () => setDeleting(ad) : null} />
                            ))}
                        </ul>
                    )}
                </>
            )}

            {showUploadModal && (
                <Dialog
                    title="Upload advertisement" description="Image or video, served in the rider app." onClose={closeUpload} onSubmit={handleUpload}
                    footer={(
                        <>
                            <button type="button" disabled={uploading} onClick={closeUpload} className="btn btn-ghost">Cancel</button>
                            <button type="submit" disabled={uploading} className="btn btn-primary">{uploading && <Spinner />}{uploading ? 'Uploading…' : 'Upload'}</button>
                        </>
                    )}
                >
                    <Field label="Media file" htmlFor="ad-file" hint={file && `${(file.size / 1024 / 1024).toFixed(1)} MB`}>
                        <input
                            id="ad-file" type="file" accept="image/*,video/*" onChange={handleFileChange} disabled={uploading}
                            className="field h-auto cursor-pointer p-1 file:mr-3 file:h-7 file:cursor-pointer file:rounded-md file:border-0 file:bg-raised file:px-3 file:text-sm file:font-medium file:text-fg"
                        />
                    </Field>
                    <Field label="Price in rupees" htmlFor="ad-price">
                        <input
                            id="ad-price" type="number" min="0" inputMode="decimal" value={adPrice} disabled={uploading}
                            onChange={(e) => setAdPrice(e.target.value)} placeholder="500" className="field"
                        />
                    </Field>
                    {uploading && (
                        <div>
                            <p className="mb-1.5 flex justify-between text-sm text-fg-2"><span>Uploading</span><span className="tabular-nums">{Math.round(uploadProgress)}%</span></p>
                            <Bar percent={uploadProgress} label="Upload progress" className="bg-brand" />
                        </div>
                    )}
                </Dialog>
            )}

            {selectedAd && (
                <Lightbox
                    src={selectedAd.adUrl} video={selectedAd.adType === 'video'} alt="Advertisement preview" onClose={() => setSelectedAd(null)}
                    caption={<><span className="font-semibold text-fg">{money(selectedAd.adPrice)}</span>, {impressionsOf(selectedAd).toLocaleString('en-IN')} impressions</>}
                />
            )}

            {deleting && (
                <ConfirmDialog
                    title="Delete this advertisement?" danger confirmLabel="Delete" busyLabel="Deleting…" busy={deleteBusy}
                    onConfirm={() => handleDelete(deleting)} onClose={() => setDeleting(null)}
                >
                    Riders stop seeing it and its file is deleted. This cannot be undone.
                </ConfirmDialog>
            )}
        </div>
    );
}

const Bar = ({ percent, label, className }) => (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-raised">
        <div className={`h-full rounded-full transition-[width] duration-150 ${className}`} style={{ width: `${percent}%` }} />
    </div>
);

function AdCard({ ad, onPreview, onDelete }) {
    const seen = impressionsOf(ad);
    const cap = Number(ad.maxImpressions || 0);
    const isVideo = ad.adType === 'video';
    const [broken, setBroken] = useState(false);
    return (
        <li className="card flex flex-col overflow-hidden">
            <button type="button" onClick={onPreview} aria-label={`Preview advertisement ${ad.adId ?? ''}`} className="relative block aspect-video w-full overflow-hidden bg-raised -outline-offset-2">
                {broken ? (
                    <span className="grid size-full place-content-center justify-items-center gap-1.5 text-sm text-fg-3">
                        <ImageOff className="size-5" aria-hidden="true" /> File not available
                    </span>
                ) : isVideo ? (
                    <>
                        <video src={ad.adUrl} className="size-full object-cover" muted playsInline preload="metadata" onError={() => setBroken(true)} />
                        <span className="absolute inset-0 grid place-items-center">
                            <span className="grid size-11 place-items-center rounded-full bg-black/60 text-white"><Play className="size-5" aria-hidden="true" /></span>
                        </span>
                    </>
                ) : <img src={ad.adUrl} alt="" className="size-full object-cover" loading="lazy" onError={() => setBroken(true)} />}
            </button>

            <div className="flex flex-1 flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-lg font-semibold text-fg tabular-nums">{money(ad.adPrice)}</p>
                        <p className="truncate font-mono text-xs text-fg-3" title={ad.adId}>{ad.adId}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                        {ad.isActive === false && <span className="pill pill-warn">Paused</span>}
                        <span className="pill pill-tag pill-neutral">{isVideo ? 'Video' : 'Image'}</span>
                    </div>
                </div>
                <div className="mt-auto">
                    <p className="flex justify-between gap-3 text-sm text-fg-2">
                        <span>Impressions</span>
                        <span className="text-fg tabular-nums">{seen.toLocaleString('en-IN')}{cap ? ` of ${cap.toLocaleString('en-IN')}` : ', no cap'}</span>
                    </p>
                    {cap > 0 && <div className="mt-1.5"><Bar percent={Math.min((seen / cap) * 100, 100)} label="Impressions used" className="bg-info" /></div>}
                </div>
                {onDelete && <button type="button" onClick={onDelete} className="btn btn-danger btn-sm"><Trash2 /> Delete</button>}
            </div>
        </li>
    );
}
