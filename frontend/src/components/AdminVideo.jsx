import { useEffect, useState } from 'react';
import axiosClient from '../utils/axiosClient'
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { NavLink } from 'react-router';

const AdminVideo = () => {
  const [problems, setProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [protecting, setProtecting] = useState('');
  const [notice, setNotice] = useState('');
  const protectVideo = async id => {
    setProtecting(id); setError(null); setNotice('');
    try { const { data } = await axiosClient.post(`/video/protect/${id}`); setNotice(data.message); setProblems(previous => previous.map(problem => problem._id === id ? { ...problem, videoProtected: true } : problem)); }
    catch (e) { setError(apiErrorMessage(e, 'Unable to protect the video. Please retry.')); }
    finally { setProtecting(''); }
  };


  useEffect(() => {
    fetchProblems();
  }, []);

  const fetchProblems = async () => {
    try {
      setLoading(true);
      const { data } = await axiosClient.get('/problem/getAllProblem');
      setProblems(data);
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to fetch problems'));
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete the video for this problem?')) return;

    try {
      await axiosClient.delete(`/video/delete/${id}`);
      setError(null);
      setProblems(previous => previous.map(problem => problem._id === id ? { ...problem, hasVideo: false } : problem));
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to delete video'));
      console.log(err);
    }
  };


  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <span className="loading loading-spinner loading-lg"></span>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Video Upload and Delete</h1>
      </div>

      {error && <div role="alert" className="alert alert-error mb-4">{error}</div>}
      {notice && <div role="status" className="alert alert-success mb-4">{notice}</div>}
      <p className="mb-4 text-sm opacity-75">New uploads use private delivery. Protect older videos to invalidate their public links; CDN invalidation can take a few minutes.</p>
      {!problems.length && <p>No problems found. Create a problem before uploading a video.</p>}
      <div className="overflow-x-auto">
        <table className="table table-zebra w-full">
          <thead>
            <tr>
              <th className="w-1/12">#</th>
              <th className="w-4/12">Title</th>
              <th className="w-2/12">Difficulty</th>
              <th className="w-3/12">Tags</th>
              <th>Upload</th><th>Video access</th><th>Delete video</th>
            </tr>
          </thead>
          <tbody>
            {problems.map((problem, index) => (
              <tr key={problem._id}>
                <th>{index + 1}</th>
                <td>{problem.title}</td>
                <td>
                  <span className={`badge ${
                    problem.difficulty === 'easy'
                      ? 'badge-success'
                      : problem.difficulty === 'medium'
                        ? 'badge-warning'
                        : 'badge-error'
                  }`}>
                    {problem.difficulty}
                  </span>
                </td>
                <td>
                  <span className="badge badge-outline">
                    {problem.tags}
                  </span>
                </td>
                <td>
                  <div className="flex space-x-1">
                     <NavLink
                        to={problem.hasVideo ? `/problem/${problem._id}` : `/admin/upload/${problem._id}`}
                        className={`btn bg-blue-600`}
                        >
                        {problem.hasVideo ? 'View problem' : 'Upload'}
                    </NavLink>
                  </div>
                </td>
                <td>{problem.hasVideo ? problem.videoProtected ? <span className="badge badge-success">Private delivery</span> : <button className="btn btn-sm btn-warning" disabled={!!protecting} onClick={() => protectVideo(problem._id)}>{protecting === problem._id ? 'Protecting…' : 'Protect video'}</button> : '—'}</td>
                <td>
                  <div className="flex space-x-2">
                    <button
                      disabled={!problem.hasVideo}
                      onClick={() => handleDelete(problem._id)}
                      className="btn btn-sm btn-error"
                    >
                      Delete Video
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AdminVideo;
