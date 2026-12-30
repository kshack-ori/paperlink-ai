
import { useState, useEffect, useRef } from 'react';

import {
  FileText,
  FolderOpen,
  Upload,
  Search,
  Download,
  Trash2,
  RefreshCw,
  AlertCircle,
  Image as ImageIcon
} from 'lucide-react';

import {
  uploadMaterial,
  getMaterials,
  downloadMaterial,
  deleteMaterial,
  validateMaterial
} from './material-api.js';

export default function RemoteMaterials({
  workspaceId,
  channels = [],
  activeChannelId,
  token,
  user
}) {
  const [materials, setMaterials] = useState([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');

  const [subject, setSubject] = useState('all');
  

  const [uploadChannel, setUploadChannel] = useState(
    activeChannelId == null
      ? ''
      : String(activeChannelId)
  );

  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [actionId, setActionId] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fileInput = useRef(null);
  const requestId = useRef(0);

  async function refresh() {
    const current = ++requestId.current;

    setLoading(true);
    setError('');

    try {
      const result = await getMaterials(
        workspaceId,
        token
      );

      if (current === requestId.current) {
        setMaterials(result);
      }
    } catch (e) {
      if (current === requestId.current) {
        setError(e.message);
      }
    } finally {
      if (current === requestId.current) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    setMaterials([]);
    setSuccess('');
    refresh();

    return () => {
      requestId.current++;
    };
  }, [workspaceId, token]);

  useEffect(() => {
setSubject('all');

    setUploadChannel(
      activeChannelId == null
        ? ''
        : String(activeChannelId)
    );
  }, [activeChannelId, workspaceId]);

  function chooseFile(event) {
    setError('');
    setSuccess('');

    const selected = event.target.files?.[0];

    if (!selected) {
      setFile(null);
      return;
    }

    try {
      validateMaterial(selected);
      setFile(selected);
    } catch (e) {
      setFile(null);
      event.target.value = '';
      setError(e.message);
    }
  }

  async function handleUpload(event) {
    event.preventDefault();

    if (uploading) return;

    setError('');
    setSuccess('');

    if (!uploadChannel) {
      setError('Please select a subject channel.');
      return;
    }

    try {
      validateMaterial(file);
      setUploading(true);

      await uploadMaterial(
        workspaceId,
        Number(uploadChannel),
        file,
        token
      );

      setSuccess('Material uploaded successfully.');
      setFile(null);

      if (fileInput.current) {
        fileInput.current.value = '';
      }

      setSubject(String(uploadChannel));

      await refresh();

    } catch (e) {
      setError(e.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(material) {
    setError('');
    setSuccess('');
    setActionId(material.id);

    try {
      await downloadMaterial(
        material.id,
        material.filename,
        token
      );

      setSuccess('Download initiated.');
    } catch (e) {
      setError(e.message);
    } finally {
      setActionId(null);
    }
  }

  async function handleDelete(material) {
    const confirmed = window.confirm(
      `Delete "${material.filename}" from this workspace?`
    );

    if (!confirmed) return;

    setError('');
    setSuccess('');
    setActionId(material.id);

    try {
      await deleteMaterial(material.id, token);

      setSuccess('Material deleted successfully.');

      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setActionId(null);
    }
  }

  function extension(material) {
    return String(material.file_type || '')
      .toLowerCase()
      .replace(/^\./, '');
  }

  function channelName(id) {
    return channels.find(
      channel => String(channel.id) === String(id)
    )?.name || 'Subject channel';
  }

  const visibleMaterials = materials.filter(material => {
    const ext = extension(material);

    const matchesQuery = String(material.filename || '')
      .toLowerCase()
      .includes(query.toLowerCase().trim());

    const matchesSubject =
      subject === 'all' ||
      String(material.channel_id) === subject;

    const matchesType =
      filter === 'all' ||
      (filter === 'pdf' && ext === 'pdf') ||
      (filter === 'documents' &&
        ['doc', 'docx'].includes(ext)) ||
      (filter === 'images' &&
        ['png', 'jpg', 'jpeg'].includes(ext));

    return matchesQuery && matchesSubject && matchesType;
  });

  const controlStyle = {
    background: 'rgba(15,23,42,0.8)',
    border: '1px solid rgba(148,163,184,0.2)',
    borderRadius: 10,
    color: 'inherit',
    padding: '10px 12px',
    minWidth: 0
  };

  return (
<section
  style={{
    display: 'flex',
    flexDirection: 'column',
    gap: 20,
    padding: '20px 12px',
    minWidth: 0,
    minHeight: 0,
    flex: '1 1 0%',
    overflowY: 'auto',
    overflowX: 'hidden'
  }}
>
    
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12
        }}
      >
        <div>
          <div className="eyebrow">
            CONNECTED / SHARED KNOWLEDGE
          </div>

          <h1>Study materials.</h1>

          <p style={{ opacity: 0.7 }}>
            Your classroom's shared knowledge, organized.
          </p>
        </div>

        <button
          className="button secondary"
          onClick={refresh}
          disabled={loading || uploading}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      <form
        className="panel"
        onSubmit={handleUpload}
        style={{
          padding: 20,
          display: 'grid',
          gap: 14,
          borderRadius: 16
        }}
      >
        <h3>
          <Upload size={18} /> Share study material
        </h3>

        <label>Subject channel</label>

        <select
          value={uploadChannel}
          style={controlStyle}
          disabled={uploading}
          onChange={e => setUploadChannel(e.target.value)}
        >
          <option value="">Select subject</option>

          {channels.map(channel => (
            <option key={channel.id} value={channel.id}>
              {channel.name}
            </option>
          ))}
        </select>

        <input
          type="file"
          ref={fileInput}
          accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
          onChange={chooseFile}
          disabled={uploading}
          style={controlStyle}
        />

        <small style={{ opacity: 0.65 }}>
          PDF, DOC, DOCX and images.
          Maximum 10 MB per file.
        </small>

        {file && (
          <p>
            {file.name} · {
              (file.size / 1024).toFixed(1)
            } KB
          </p>
        )}

        <button
          className="button primary"
          type="submit"
          disabled={
            uploading || !file || !uploadChannel
          }
        >
          <Upload size={16} />

          {uploading
            ? 'Uploading material...'
            : 'Upload material'}
        </button>
      </form>

      {error && (
        <div
          role="alert"
          style={{
            color: '#fca5a5',
            padding: 14,
            borderRadius: 10,
            background: 'rgba(239,68,68,0.08)'
          }}
        >
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          style={{
            color: '#86efac',
            padding: 14,
            borderRadius: 10,
            background: 'rgba(34,197,94,0.08)'
          }}
        >
          {success}
        </div>
      )}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap'
        }}
      >
        <Search size={18} />

        <input
          style={{ ...controlStyle, flex: '1 1 180px' }}
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search study materials..."
          aria-label="Search materials"
        />

        <select
          style={controlStyle}
          value={subject}
          aria-label="Filter by subject"
          onChange={e => setSubject(e.target.value)}
        >
          <option value="all">All subjects</option>

          {channels.map(channel => (
            <option key={channel.id} value={channel.id}>
              {channel.name}
            </option>
          ))}
        </select>
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8
        }}
      >
        {[
          ['all', 'All files'],
          ['pdf', 'PDFs'],
          ['documents', 'Documents'],
          ['images', 'Images']
        ].map(([value, label]) => (
          <button
            key={value}
            className={`button ${
              filter === value
                ? 'primary'
                : 'secondary'
            }`}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>

      <div style={{ opacity: 0.7 }}>
        {visibleMaterials.length} materials
      </div>

      {loading ? (
        <div role="status" className="skeleton">
          <span />
          <span />
          <span />
          Loading shared materials...
        </div>
      ) : visibleMaterials.length === 0 ? (
        <div
          className="panel"
          style={{
            padding: 40,
            textAlign: 'center'
          }}
        >
          <FolderOpen size={38} />

          <h3>
            {error
              ? 'Unable to load materials'
              : 'No materials found'}
          </h3>

          <p>
            Upload study materials or change your filters.
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {visibleMaterials.map(material => {
            const ext = extension(material);

            const MaterialIcon =
              ['png', 'jpg', 'jpeg'].includes(ext)
                ? ImageIcon
                : FileText;

            const isUploader =
              user?.id != null &&
              String(user.id) ===
                String(material.uploader_id);

            return (
              <article
                className="panel"
                key={material.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 14,
                  padding: 16,
                  borderRadius: 14
                }}
              >
                <div
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    background: 'rgba(56,189,248,0.1)',
                    color: '#38bdf8'
                  }}
                >
                  <MaterialIcon size={26} />
                </div>

                <div
                  style={{
                    flex: '1 1 180px',
                    minWidth: 0,
                    overflowWrap: 'anywhere'
                  }}
                >
                  <strong>{material.filename}</strong>

                  <p style={{ opacity: 0.65 }}>
                    {channelName(material.channel_id)}
                    {' · '}
                    {ext.toUpperCase()}
                  </p>

                  <small style={{ opacity: 0.6 }}>
                    {material.uploaded_at
                      ? new Date(
                          material.uploaded_at
                        ).toLocaleString()
                      : ''}

                    {isUploader ? ' · Uploaded by you' : ''}
                  </small>
                </div>

                <button
                  className="button secondary"
                  onClick={() => handleDownload(material)}
                  disabled={actionId !== null}
                  title="Download material"
                  aria-label={`Download ${material.filename}`}
                >
                  <Download size={17} />
                </button>

                {isUploader && (
                  <button
                    className="button secondary"
                    disabled={actionId !== null}
                    onClick={() => handleDelete(material)}
                    title="Delete material"
                    aria-label={`Delete ${material.filename}`}
                    style={{ color: '#fca5a5' }}
                  >
                    <Trash2 size={17} />
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
